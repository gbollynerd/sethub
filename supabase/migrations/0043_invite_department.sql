-- 0043: pick a department when joining; add people to it once they're in.
--
-- 1. app.enroll_department adds an active set member to a department,
--    following that department's own join setting (open: straight in,
--    request: asks, anything else: skipped), plus its member role and
--    channels.
-- 2. A trigger runs it whenever a membership becomes active, or its
--    department changes, so a department chosen while waiting for approval
--    is applied on approval. Before this, a choice made while pending was
--    stored but never applied, and a department invite that needed approval
--    failed outright.
-- 3. redeem_invite takes the department a new member picked (profile key
--    department_id) for set invites, and no longer fails for department
--    invites that need approval.
-- 4. invite_departments / set_join_departments list a set's departments for
--    someone who isn't a member yet, so they can choose one.

create or replace function app.enroll_department(p_membership uuid, p_department uuid)
returns void language plpgsql security definer set search_path = public, app as $$
declare d set_departments; m set_memberships; v_role uuid;
begin
  select * into d from set_departments where id = p_department;
  if not found or d.join_policy not in ('open', 'request') then return; end if;
  select * into m from set_memberships where id = p_membership;
  if not found or m.set_id <> d.set_id or m.status <> 'active' then return; end if;

  insert into department_memberships (department_id, membership_id, status, is_primary)
  values (d.id, m.id, (case when d.join_policy = 'open' then 'active' else 'pending' end)::membership_status, true)
  on conflict (department_id, membership_id) do nothing;

  select id into v_role from set_roles
   where set_id = d.set_id and department_id = d.id and key = 'dept_member';
  if v_role is not null and d.join_policy = 'open' then
    insert into member_roles (membership_id, role_id, status)
    values (m.id, v_role, 'accepted') on conflict do nothing;
  end if;

  if d.join_policy = 'open' then
    insert into channel_members (channel_id, membership_id)
    select c.id, m.id from channels c
     where c.department_id = d.id and c.archived_at is null
    on conflict do nothing;
  end if;
end $$;
revoke all on function app.enroll_department(uuid, uuid) from public, anon, authenticated;

create or replace function app.ensure_member_department()
returns trigger language plpgsql security definer set search_path = public, app as $$
begin
  if new.status = 'active' and new.department_id is not null
     and (tg_op = 'INSERT' or old.status is distinct from 'active'
          or old.department_id is distinct from new.department_id) then
    perform app.enroll_department(new.id, new.department_id);
  end if;
  return null;
end $$;

drop trigger if exists trg_member_department on set_memberships;
create trigger trg_member_department after insert or update of status, department_id on set_memberships
  for each row execute function app.ensure_member_department();

create or replace function redeem_invite(p_token text, p_profile jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = public, app, extensions as $$
declare
  i invites;
  s sets;
  v_existing set_memberships;
  v_found boolean;
  v_membership uuid;
  v_status membership_status;
  v_dept uuid;
begin
  if auth.uid() is null then raise exception 'authentication required'; end if;
  -- Trusted path: lets app.guard_membership_self_edit allow the status change.
  perform set_config('app.membership_rpc', 'on', true);

  select * into i from invites
   where (token = p_token or code = upper(p_token)) for update;
  if not found then raise exception 'invite not found'; end if;
  if i.revoked_at is not null then raise exception 'this invite has been revoked'; end if;
  if i.expires_at is not null and i.expires_at <= now() then raise exception 'this invite has expired'; end if;
  if i.max_uses is not null and i.use_count >= i.max_uses then raise exception 'this invite has been fully used'; end if;
  select * into s from sets where id = i.set_id;

  -- The department: fixed by a department invite, otherwise the one picked.
  v_dept := case when i.scope = 'department' then i.department_id
                 else nullif(p_profile->>'department_id', '')::uuid end;
  if v_dept is not null and not exists (
       select 1 from set_departments d where d.id = v_dept and d.set_id = i.set_id) then
    raise exception 'Choose one of this set''s departments.';
  end if;

  select * into v_existing from set_memberships
   where set_id = i.set_id and user_id = auth.uid();
  v_found := found;

  if v_found and v_existing.status = 'suspended' then
    raise exception 'Your membership in this set is suspended. Please contact the set administrators.';
  end if;

  if v_found and v_existing.status in ('active', 'pending') then
    v_membership := v_existing.id;
    -- Fill in a department for someone who never had one.
    if v_dept is not null and v_existing.department_id is null then
      update set_memberships set department_id = v_dept where id = v_membership;
    end if;
  else
    if v_dept is null and s.departments_enabled and s.department_required then
      raise exception 'Choose your department.';
    end if;
    -- New member, or someone returning after leaving / being declined / removed.
    -- A removed member always goes back through review.
    v_status := (case
                   when v_found and v_existing.status = 'removed' then 'pending'
                   when i.auto_approve then 'active'
                   else 'pending' end)::membership_status;

    insert into set_memberships (set_id, user_id, status, invited_by, invite_id,
                                 approved_at, nickname, student_id, course, class_arm, department_id)
    values (i.set_id, auth.uid(), v_status, i.created_by, i.id,
            case when v_status = 'active' then now() else null end,
            nullif(p_profile->>'nickname',''), nullif(p_profile->>'student_id',''),
            nullif(p_profile->>'course',''), nullif(p_profile->>'class_arm',''), v_dept)
    on conflict (set_id, user_id) do update
      set status = excluded.status, invite_id = excluded.invite_id,
          invited_by = excluded.invited_by, approved_at = excluded.approved_at,
          department_id = coalesce(excluded.department_id, set_memberships.department_id)
    returning id into v_membership;
    -- Member role + public channels: trg_member_baseline. Department: trg_member_department.
  end if;

  if i.grant_role_id is not null then
    insert into member_roles (membership_id, role_id, status, assigned_by)
    values (v_membership, i.grant_role_id, 'accepted', i.created_by) on conflict do nothing;
  end if;

  -- Already-active members joining another department through its invite.
  if v_dept is not null then
    perform app.enroll_department(v_membership, v_dept);
  end if;

  if i.scope = 'group' and i.group_id is not null then
    insert into group_members (group_id, membership_id, status, invited_by)
    values (i.group_id, v_membership, 'active', i.created_by) on conflict do nothing;
  elsif i.scope = 'channel' and i.channel_id is not null then
    insert into channel_members (channel_id, membership_id)
    values (i.channel_id, v_membership) on conflict do nothing;
  end if;

  update exco_appointments
     set membership_id = v_membership, status = 'accepted', responded_at = now()
   where invite_id = i.id and membership_id is null;

  update invites set use_count = use_count + 1 where id = i.id;
  insert into invite_redemptions (invite_id, user_id) values (i.id, auth.uid())
  on conflict do nothing;

  return jsonb_build_object(
    'set_id', i.set_id, 'membership_id', v_membership,
    'department_id', v_dept, 'scope', i.scope,
    'status', (select status from set_memberships where id = v_membership));
end $$;

-- Departments a new member can pick from, for a valid set invite.
create or replace function public.invite_departments(p_token text)
returns table (id uuid, name text, required boolean)
language sql stable security definer set search_path = public, app as $$
  select d.id, d.name, s.department_required
    from invites i
    join sets s on s.id = i.set_id
    join set_departments d on d.set_id = s.id
   where (i.token = p_token or i.code = upper(p_token))
     and i.revoked_at is null
     and s.departments_enabled
     and d.is_visible_to_set
     and d.join_policy in ('open', 'request')
   order by d.name;
$$;
revoke all on function public.invite_departments(text) from public, anon;
grant execute on function public.invite_departments(text) to authenticated;

-- Same, for someone joining a listed set without an invite.
create or replace function public.set_join_departments(p_set uuid)
returns table (id uuid, name text, required boolean)
language sql stable security definer set search_path = public, app as $$
  select d.id, d.name, s.department_required
    from sets s
    join set_departments d on d.set_id = s.id
   where s.id = p_set
     and (s.discoverable or app.is_set_member(s.id))
     and s.departments_enabled
     and d.is_visible_to_set
     and d.join_policy in ('open', 'request')
   order by d.name;
$$;
revoke all on function public.set_join_departments(uuid) from public, anon;
grant execute on function public.set_join_departments(uuid) to authenticated;
