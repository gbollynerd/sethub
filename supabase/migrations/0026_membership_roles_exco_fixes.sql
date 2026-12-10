-- ============================================================================
-- SetHub — 0026 MEMBERSHIP, ROLE & EXCO FIXES (Dec 2026 review)
--
-- 1. Suspension now survives a rejoin. redeem_invite() only looked for an
--    *active* membership, so a suspended member fell through to the INSERT and
--    its ON CONFLICT branch flipped them back to 'active'.
-- 2. is_set_admin() treated any role with >=1 permission as admin — including
--    the baseline Member role (members.view). Ordinary members could read
--    draft announcements, admin-only documents and private groups, and delete
--    any file in the set's storage. It now requires an admin-grade permission.
-- 3. Approving a pending member never granted the Member role or the public
--    channels. A trigger now does that for every path into 'active'.
-- 4. EXCO positions are linked to their matching role. Appointing someone
--    grants the role (and its permissions); removing them revokes it.
-- 5. Guard rails for the new roles editor: the Owner role cannot be edited or
--    deleted, the Member role cannot be deleted, and only known permission
--    keys can be stored.
-- 6. EXCO positions can be archived (kept for history) instead of deleted.
-- ============================================================================

-- ---------------------------------------------------------------- 2. admin --
create or replace function app.is_set_admin(p_set uuid, p_user uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public, app as $$
  select app.is_set_owner(p_set, p_user)
      or app.is_platform_admin(p_user)
      or exists (select 1 from set_memberships m
          join member_roles mr on mr.membership_id = m.id and mr.status = 'accepted'
                              and (mr.expires_at is null or mr.expires_at > now())
          join set_roles r on r.id = mr.role_id
         where m.set_id = p_set and m.user_id = p_user and m.status = 'active'
           and r.department_id is null
           and (r.is_owner_role
                or r.permissions && array['settings.manage','members.approve','members.remove',
                                          'members.suspend','roles.manage','roles.assign',
                                          'announcements.manage','documents.manage','groups.manage']));
$$;

-- ----------------------------------------------- 3. baseline on activation --
create or replace function app.ensure_member_baseline()
returns trigger language plpgsql security definer set search_path = public, app as $$
begin
  if new.status = 'active' and (tg_op = 'INSERT' or old.status is distinct from 'active') then
    insert into member_roles (membership_id, role_id, status, assigned_by)
    select new.id, r.id, 'accepted', coalesce(new.approved_by, new.invited_by)
      from set_roles r
     where r.set_id = new.set_id and r.department_id is null and r.key = 'member'
    on conflict (membership_id, role_id) do nothing;

    insert into channel_members (channel_id, membership_id)
    select c.id, new.id from channels c
     where c.set_id = new.set_id and c.department_id is null
       and c.visibility = 'public' and c.archived_at is null
    on conflict do nothing;
  end if;
  return null;
end $$;

drop trigger if exists trg_member_baseline on set_memberships;
create trigger trg_member_baseline after insert or update of status on set_memberships
  for each row execute function app.ensure_member_baseline();

-- Backfill anyone already active without the baseline.
insert into member_roles (membership_id, role_id, status)
select m.id, r.id, 'accepted'
  from set_memberships m
  join set_roles r on r.set_id = m.set_id and r.department_id is null and r.key = 'member'
 where m.status = 'active'
on conflict (membership_id, role_id) do nothing;

insert into channel_members (channel_id, membership_id)
select c.id, m.id
  from set_memberships m
  join channels c on c.set_id = m.set_id and c.department_id is null
                 and c.visibility = 'public' and c.archived_at is null
 where m.status = 'active'
on conflict do nothing;

-- ------------------------------------------------------ 1. rejoin paths --
create or replace function redeem_invite(p_token text, p_profile jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = public, app, extensions as $$
declare
  i invites;
  v_existing set_memberships;
  v_membership uuid;
  v_status membership_status;
begin
  if auth.uid() is null then raise exception 'authentication required'; end if;

  select * into i from invites
   where (token = p_token or code = upper(p_token)) for update;
  if not found then raise exception 'invite not found'; end if;
  if i.revoked_at is not null then raise exception 'this invite has been revoked'; end if;
  if i.expires_at is not null and i.expires_at <= now() then raise exception 'this invite has expired'; end if;
  if i.max_uses is not null and i.use_count >= i.max_uses then raise exception 'this invite has been fully used'; end if;

  select * into v_existing from set_memberships
   where set_id = i.set_id and user_id = auth.uid();

  if found and v_existing.status = 'suspended' then
    raise exception 'Your membership in this set is suspended. Please contact the set administrators.';
  end if;

  if found and v_existing.status in ('active', 'pending') then
    v_membership := v_existing.id;
  else
    -- New member, or someone returning after leaving / being declined / removed.
    -- A removed member always goes back through review.
    v_status := (case
                   when found and v_existing.status = 'removed' then 'pending'
                   when i.auto_approve then 'active'
                   else 'pending' end)::membership_status;

    insert into set_memberships (set_id, user_id, status, invited_by, invite_id,
                                 approved_at, nickname, student_id, course, class_arm)
    values (i.set_id, auth.uid(), v_status, i.created_by, i.id,
            case when v_status = 'active' then now() else null end,
            nullif(p_profile->>'nickname',''), nullif(p_profile->>'student_id',''),
            nullif(p_profile->>'course',''), nullif(p_profile->>'class_arm',''))
    on conflict (set_id, user_id) do update
      set status = excluded.status, invite_id = excluded.invite_id,
          invited_by = excluded.invited_by, approved_at = excluded.approved_at
    returning id into v_membership;
    -- Member role + public channels come from trg_member_baseline.
  end if;

  if i.grant_role_id is not null then
    insert into member_roles (membership_id, role_id, status, assigned_by)
    values (v_membership, i.grant_role_id, 'accepted', i.created_by) on conflict do nothing;
  end if;

  if i.scope = 'department' and i.department_id is not null then
    perform join_department(i.department_id, true);
  elsif i.scope = 'group' and i.group_id is not null then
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
    'department_id', i.department_id, 'scope', i.scope);
end $$;

create or replace function join_set(
  p_set_id uuid, p_department_id uuid default null, p_profile jsonb default '{}'::jsonb)
returns uuid language plpgsql security definer set search_path = public, app, extensions as $$
declare s sets; v_existing set_memberships; v_membership uuid; v_status membership_status;
begin
  if auth.uid() is null then raise exception 'authentication required'; end if;
  select * into s from sets where id = p_set_id;
  if not found then raise exception 'set not found'; end if;

  select * into v_existing from set_memberships where set_id = p_set_id and user_id = auth.uid();
  if found and v_existing.status = 'suspended' then
    raise exception 'Your membership in this set is suspended. Please contact the set administrators.';
  end if;
  if found and v_existing.status in ('active','pending') then
    return v_existing.id;
  end if;

  if s.join_policy = 'closed' then raise exception 'this set is not accepting new members'; end if;

  v_status := (case
                 when found and v_existing.status = 'removed' then 'pending'
                 when s.join_policy = 'open' then 'active'
                 else 'pending' end)::membership_status;

  insert into set_memberships (
    set_id, user_id, status, nickname, student_id, class_arm, course,
    admission_year, graduation_year, department_id, house_id, hostel_id,
    was_prefect, prefect_position, school_name_used
  ) values (
    p_set_id, auth.uid(), v_status,
    nullif(p_profile->>'nickname',''), nullif(p_profile->>'student_id',''),
    nullif(p_profile->>'class_arm',''), nullif(p_profile->>'course',''),
    nullif(p_profile->>'admission_year','')::int,
    coalesce(nullif(p_profile->>'graduation_year','')::int, s.graduation_year),
    p_department_id,
    nullif(p_profile->>'house_id','')::uuid, nullif(p_profile->>'hostel_id','')::uuid,
    coalesce((p_profile->>'was_prefect')::boolean, false),
    nullif(p_profile->>'prefect_position',''), nullif(p_profile->>'school_name_used','')
  )
  on conflict (set_id, user_id) do update set status = excluded.status
  returning id into v_membership;

  if v_status = 'active' then
    if p_department_id is not null then perform join_department(p_department_id, true); end if;
    insert into activity_feed (set_id, actor_id, verb, object_type, object_id, icon)
    values (p_set_id, auth.uid(), 'joined the set', 'membership', v_membership, 'user-plus');
  end if;

  return v_membership;
end $$;

-- ------------------------------------------------- 4. EXCO -> role link --
alter table member_roles add column if not exists source text not null default 'manual'
  check (source in ('manual','exco','invite','system'));
alter table exco_positions add column if not exists archived_at timestamptz;

-- Link existing positions to the same-named role in their set.
update exco_positions p
   set default_role_id = r.id
  from set_roles r
 where p.default_role_id is null and r.set_id = p.set_id and r.department_id is null
   and not r.is_owner_role and lower(r.name) = lower(p.name);

create or replace function app.link_exco_position_role()
returns trigger language plpgsql security definer set search_path = public, app as $$
begin
  if new.default_role_id is null and new.set_id is not null then
    select r.id into new.default_role_id from set_roles r
     where r.set_id = new.set_id and r.department_id is null and not r.is_owner_role
       and lower(r.name) = lower(new.name)
     limit 1;
  end if;
  return new;
end $$;
drop trigger if exists trg_link_exco_role on exco_positions;
create trigger trg_link_exco_role before insert on exco_positions
  for each row execute function app.link_exco_position_role();

-- Recompute EXCO-sourced roles for one membership from its live appointments.
create or replace function app.sync_exco_roles(p_membership uuid)
returns void language plpgsql security definer set search_path = public, app as $$
begin
  if p_membership is null then return; end if;

  insert into member_roles (membership_id, role_id, status, source)
  select distinct a.membership_id, p.default_role_id, 'accepted', 'exco'
    from exco_appointments a
    join exco_positions p on p.id = a.position_id
    join exco_terms t on t.id = a.term_id and t.is_current
   where a.membership_id = p_membership and a.status = 'accepted'
     and p.default_role_id is not null
  on conflict (membership_id, role_id) do nothing;

  delete from member_roles mr
   where mr.membership_id = p_membership and mr.source = 'exco'
     and not exists (
       select 1 from exco_appointments a
         join exco_positions p on p.id = a.position_id
         join exco_terms t on t.id = a.term_id and t.is_current
        where a.membership_id = p_membership and a.status = 'accepted'
          and p.default_role_id = mr.role_id);
end $$;

create or replace function app.trg_sync_exco_roles()
returns trigger language plpgsql security definer set search_path = public, app as $$
begin
  if tg_op in ('UPDATE','DELETE') then perform app.sync_exco_roles(old.membership_id); end if;
  if tg_op in ('INSERT','UPDATE') then perform app.sync_exco_roles(new.membership_id); end if;
  return null;
end $$;
drop trigger if exists trg_sync_exco_roles on exco_appointments;
create trigger trg_sync_exco_roles after insert or update or delete on exco_appointments
  for each row execute function app.trg_sync_exco_roles();

-- Re-sync holders when a position's linked role changes, or when the current
-- term switches.
create or replace function app.trg_resync_exco_position()
returns trigger language plpgsql security definer set search_path = public, app as $$
declare v_m uuid;
begin
  for v_m in select distinct membership_id from exco_appointments
              where position_id = new.id and membership_id is not null loop
    perform app.sync_exco_roles(v_m);
  end loop;
  return null;
end $$;
drop trigger if exists trg_resync_exco_position on exco_positions;
create trigger trg_resync_exco_position after update of default_role_id on exco_positions
  for each row execute function app.trg_resync_exco_position();

create or replace function app.trg_resync_exco_term()
returns trigger language plpgsql security definer set search_path = public, app as $$
declare v_m uuid;
begin
  for v_m in select distinct a.membership_id from exco_appointments a
              join exco_terms t on t.id = a.term_id
             where t.set_id = new.set_id and a.membership_id is not null loop
    perform app.sync_exco_roles(v_m);
  end loop;
  return null;
end $$;
drop trigger if exists trg_resync_exco_term on exco_terms;
create trigger trg_resync_exco_term after update of is_current on exco_terms
  for each row when (new.is_current) execute function app.trg_resync_exco_term();

-- Backfill: grant roles to everyone currently holding office.
do $$
declare v_m uuid;
begin
  for v_m in select distinct membership_id from exco_appointments where membership_id is not null loop
    perform app.sync_exco_roles(v_m);
  end loop;
end $$;

-- ------------------------------------------------------- 5. role guards --
create or replace function app.guard_set_roles()
returns trigger language plpgsql security definer set search_path = public, app as $$
declare v_bad text;
begin
  if tg_op = 'DELETE' then
    if old.is_owner_role then raise exception 'The Owner role cannot be deleted.'; end if;
    if old.key = 'member' and old.department_id is null then
      raise exception 'The Member role cannot be deleted — every member needs it.';
    end if;
    return old;
  end if;

  if tg_op = 'UPDATE' and old.is_owner_role then
    if new.permissions is distinct from old.permissions or new.is_owner_role is distinct from old.is_owner_role
       or new.key is distinct from old.key then
      raise exception 'The Owner role always has every permission and cannot be changed.';
    end if;
  end if;
  if tg_op = 'UPDATE' and old.key = 'member' and new.key is distinct from old.key then
    raise exception 'The Member role key cannot be changed.';
  end if;
  if tg_op = 'INSERT' and new.is_owner_role and exists (
       select 1 from set_roles where set_id = new.set_id and is_owner_role) then
    raise exception 'Only one Owner role is allowed.';
  end if;
  if tg_op = 'UPDATE' and new.is_owner_role and not old.is_owner_role then
    raise exception 'Only one Owner role is allowed.';
  end if;

  select string_agg(p, ', ') into v_bad
    from unnest(new.permissions) p where not exists (select 1 from permissions where key = p);
  if v_bad is not null then raise exception 'Unknown permission(s): %', v_bad; end if;

  new.updated_at := now();
  return new;
end $$;
drop trigger if exists trg_guard_set_roles on set_roles;
create trigger trg_guard_set_roles before insert or update or delete on set_roles
  for each row execute function app.guard_set_roles();
