-- 0044: ask for house and hostel (as well as department) when someone joins.
--
-- 1. redeem_invite saves the house and hostel a new member picked, after
--    checking they belong to the set's school.
-- 2. join_options returns everything a joining form needs to show (the set's
--    departments, the school's houses and hostels, and whether a department
--    is required), either for an invite token or for a listed set.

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
  v_house uuid;
  v_hostel uuid;
begin
  if auth.uid() is null then raise exception 'authentication required'; end if;
  perform set_config('app.membership_rpc', 'on', true);

  select * into i from invites
   where (token = p_token or code = upper(p_token)) for update;
  if not found then raise exception 'invite not found'; end if;
  if i.revoked_at is not null then raise exception 'this invite has been revoked'; end if;
  if i.expires_at is not null and i.expires_at <= now() then raise exception 'this invite has expired'; end if;
  if i.max_uses is not null and i.use_count >= i.max_uses then raise exception 'this invite has been fully used'; end if;
  select * into s from sets where id = i.set_id;

  v_dept := case when i.scope = 'department' then i.department_id
                 else nullif(p_profile->>'department_id', '')::uuid end;
  if v_dept is not null and not exists (
       select 1 from set_departments d where d.id = v_dept and d.set_id = i.set_id) then
    raise exception 'Choose one of this set''s departments.';
  end if;

  v_house := nullif(p_profile->>'house_id', '')::uuid;
  if v_house is not null and not exists (
       select 1 from institution_houses h where h.id = v_house and h.institution_id = s.institution_id) then
    raise exception 'Choose one of your school''s houses.';
  end if;
  v_hostel := nullif(p_profile->>'hostel_id', '')::uuid;
  if v_hostel is not null and not exists (
       select 1 from institution_hostels h where h.id = v_hostel and h.institution_id = s.institution_id) then
    raise exception 'Choose one of your school''s hostels.';
  end if;

  select * into v_existing from set_memberships
   where set_id = i.set_id and user_id = auth.uid();
  v_found := found;

  if v_found and v_existing.status = 'suspended' then
    raise exception 'Your membership in this set is suspended. Please contact the set administrators.';
  end if;

  if v_found and v_existing.status in ('active', 'pending') then
    v_membership := v_existing.id;
    if v_dept is not null and v_existing.department_id is null then
      update set_memberships set department_id = v_dept where id = v_membership;
    end if;
  else
    if v_dept is null and s.departments_enabled and s.department_required then
      raise exception 'Choose your department.';
    end if;
    v_status := (case
                   when v_found and v_existing.status = 'removed' then 'pending'
                   when i.auto_approve then 'active'
                   else 'pending' end)::membership_status;

    insert into set_memberships (set_id, user_id, status, invited_by, invite_id,
                                 approved_at, nickname, student_id, course, class_arm,
                                 department_id, house_id, hostel_id)
    values (i.set_id, auth.uid(), v_status, i.created_by, i.id,
            case when v_status = 'active' then now() else null end,
            nullif(p_profile->>'nickname',''), nullif(p_profile->>'student_id',''),
            nullif(p_profile->>'course',''), nullif(p_profile->>'class_arm',''),
            v_dept, v_house, v_hostel)
    on conflict (set_id, user_id) do update
      set status = excluded.status, invite_id = excluded.invite_id,
          invited_by = excluded.invited_by, approved_at = excluded.approved_at,
          department_id = coalesce(excluded.department_id, set_memberships.department_id),
          house_id = coalesce(excluded.house_id, set_memberships.house_id),
          hostel_id = coalesce(excluded.hostel_id, set_memberships.hostel_id)
    returning id into v_membership;
  end if;

  if i.grant_role_id is not null then
    insert into member_roles (membership_id, role_id, status, assigned_by)
    values (v_membership, i.grant_role_id, 'accepted', i.created_by) on conflict do nothing;
  end if;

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

-- What a joining form should ask: pass an invite token, or a set id for a
-- listed set (or one the caller already belongs to).
create or replace function public.join_options(p_token text default null, p_set uuid default null)
returns jsonb language sql stable security definer set search_path = public, app as $$
  with target as (
    select s.* from sets s
     where (p_token is not null and s.id = (
              select i.set_id from invites i
               where (i.token = p_token or i.code = upper(p_token)) and i.revoked_at is null))
        or (p_token is null and p_set is not null and s.id = p_set
            and (s.discoverable or app.is_set_member(s.id)))
     limit 1
  )
  select jsonb_build_object(
    'department_required', t.departments_enabled and t.department_required,
    'departments', coalesce((
      select jsonb_agg(jsonb_build_object('id', d.id, 'name', d.name) order by d.name)
        from set_departments d
       where t.departments_enabled and d.set_id = t.id
         and d.is_visible_to_set and d.join_policy in ('open', 'request')), '[]'::jsonb),
    'houses', coalesce((
      select jsonb_agg(jsonb_build_object('id', h.id, 'name', h.name) order by h.sort_order, h.name)
        from institutions inst join institution_houses h on h.institution_id = inst.id
       where inst.id = t.institution_id and inst.has_houses), '[]'::jsonb),
    'hostels', coalesce((
      select jsonb_agg(jsonb_build_object('id', h.id, 'name', h.name) order by h.sort_order, h.name)
        from institutions inst join institution_hostels h on h.institution_id = inst.id
       where inst.id = t.institution_id and inst.has_hostels), '[]'::jsonb)
  )
  from target t;
$$;
revoke all on function public.join_options(text, uuid) from public, anon;
grant execute on function public.join_options(text, uuid) to authenticated;
