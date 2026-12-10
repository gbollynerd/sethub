-- ============================================================================
-- 0035 — security hardening, EXCO history controls, reorderable lists,
--        and social sign-in profile bootstrap.
--
-- Security (every item below was reproducible through the REST API as an
-- ordinary member):
--   1. member_roles      — a member could grant themselves ANY role (Owner
--                          included). Self path removed; nobody but the owner
--                          may hand out the Owner role or change their own roles.
--   2. exco_appointments — a member could appoint themselves President with
--                          status 'accepted' and inherit the linked role.
--   3. set_memberships   — a user could insert themselves as an *active* member
--                          of any set, skipping approval; admins with
--                          members.edit_profile could approve, suspend the owner,
--                          or move a membership to another set.
--   4. sets              — settings.manage could take over owner_id, point the
--                          set at another school to edit its houses/hostels,
--                          or mark the set verified.
--   5. group_members / channel_members / department_memberships — members
--                          could add themselves to private groups, private or
--                          other-department channels, closed departments, and
--                          make themselves department admin.
--   6. payments          — members could insert their own payment as
--                          'confirmed' for another member.
--   7. messages          — authors could move a message to another channel or
--                          re-attribute it.
--   8. direct_threads / activity_feed / log_audit — spoofing other members.
--   9. anon EXECUTE revoked on SECURITY DEFINER RPCs (except preview_invite);
--      search_path pinned on three helper functions.
--
-- Guards use `current_user = 'authenticated'` so they only bite direct API
-- writes; SECURITY DEFINER RPCs (which run as the function owner) keep working.
-- ============================================================================

-- ------------------------------------------------------------- 1. roles ----
drop policy if exists member_roles_write on member_roles;
create policy member_roles_write on member_roles for all to authenticated
  using (exists (select 1 from set_memberships m where m.id = member_roles.membership_id
                  and (app.has_perm(m.set_id, 'roles.assign') or app.is_set_owner(m.set_id))))
  with check (exists (
    select 1 from set_memberships m
      join set_roles r on r.id = member_roles.role_id and r.set_id = m.set_id
     where m.id = member_roles.membership_id
       and (app.is_set_owner(m.set_id)
            or (app.has_perm(m.set_id, 'roles.assign')
                and not r.is_owner_role
                and m.user_id <> auth.uid()))));

-- ---------------------------------------------------- 2. EXCO + history ----
alter table exco_terms add column if not exists is_hidden boolean not null default false;
do $$ begin
  alter table exco_terms add constraint exco_terms_dates_ok
    check (ends_on is null or ends_on >= starts_on);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table exco_terms add constraint exco_terms_name_len check (char_length(btrim(name)) between 1 and 80);
exception when duplicate_object then null; end $$;

-- Past officers who never joined SetHub can still be recorded by name.
alter table exco_appointments add column if not exists holder_name text;
alter table exco_appointments drop constraint if exists exco_appointments_member_or_invite;
alter table exco_appointments add constraint exco_appointments_member_or_invite
  check (membership_id is not null or invite_id is not null or nullif(btrim(holder_name), '') is not null);
do $$ begin
  alter table exco_appointments add constraint exco_appointments_holder_name_len
    check (holder_name is null or char_length(holder_name) <= 120);
exception when duplicate_object then null; end $$;

-- Whether members can see previous administrations (sets.settings.excoHistory.visible, default on).
create or replace function app.exco_history_visible(p_set uuid)
returns boolean language sql stable security definer set search_path = public, app as $$
  select coalesce((select (s.settings->'excoHistory'->>'visible')::boolean from sets s where s.id = p_set), true);
$$;

create or replace function app.can_see_exco_term(p_term uuid, p_user uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public, app as $$
  select exists (
    select 1 from exco_terms t
     where t.id = p_term
       and app.is_set_member(t.set_id, p_user)
       and (t.is_current
            or app.is_set_owner(t.set_id, p_user)
            or app.has_perm(t.set_id, 'exco.manage_terms', null, p_user)
            or app.has_perm(t.set_id, 'exco.assign', null, p_user)
            or (not t.is_hidden and app.exco_history_visible(t.set_id))));
$$;

drop policy if exists exco_terms_select on exco_terms;
create policy exco_terms_select on exco_terms for select to authenticated
  using (app.can_see_exco_term(id));

drop policy if exists exco_appts_select on exco_appointments;
create policy exco_appts_select on exco_appointments for select to authenticated
  using (app.can_see_exco_term(term_id));

drop policy if exists exco_appts_write on exco_appointments;
create policy exco_appts_write on exco_appointments for all to authenticated
  using (exists (select 1 from exco_terms t where t.id = exco_appointments.term_id
                  and app.has_perm(t.set_id, 'exco.assign')))
  with check (exists (
    select 1 from exco_terms t
      join exco_positions p on p.id = exco_appointments.position_id and p.set_id = t.set_id
     where t.id = exco_appointments.term_id
       and app.has_perm(t.set_id, 'exco.assign')
       and (exco_appointments.membership_id is null or exists (
             select 1 from set_memberships m
              where m.id = exco_appointments.membership_id and m.set_id = t.set_id
                -- appointing yourself (and inheriting the role) is for the owner only
                and (m.user_id <> auth.uid() or app.is_set_owner(t.set_id))))));

-- Lets anyone who runs EXCO (not only settings.manage) flip the history switch.
create or replace function public.set_exco_history_visible(p_set uuid, p_visible boolean)
returns boolean language plpgsql security definer set search_path = public, app as $$
begin
  if not (app.is_set_owner(p_set) or app.has_perm(p_set, 'exco.manage_terms')
          or app.has_perm(p_set, 'settings.manage')) then
    raise exception 'You do not have permission to change this.';
  end if;
  update sets
     set settings = jsonb_set(coalesce(settings, '{}'::jsonb), '{excoHistory}',
                              coalesce(settings->'excoHistory', '{}'::jsonb)
                                || jsonb_build_object('visible', coalesce(p_visible, true)))
   where id = p_set;
  perform log_audit(p_set, case when p_visible then 'exco.history_shown' else 'exco.history_hidden' end,
                    'set', p_set, null, null);
  return coalesce(p_visible, true);
end $$;
revoke all on function public.set_exco_history_visible(uuid, boolean) from public, anon;
grant execute on function public.set_exco_history_visible(uuid, boolean) to authenticated;

-- ------------------------------------------------------ 3. memberships ----
drop policy if exists memberships_insert on set_memberships;
create policy memberships_insert on set_memberships for insert to authenticated
  with check ((user_id = auth.uid() and status = 'pending')
              or app.has_perm(set_id, 'members.approve') or app.is_set_owner(set_id));

-- Pattern for every guard below: a SECURITY INVOKER trigger checks
-- current_user (it is 'authenticated' only for direct REST writes; inside a
-- SECURITY DEFINER RPC it is the function owner) and hands the row to a
-- SECURITY DEFINER implementation that can read past RLS.

create or replace function app.guard_membership_admin_impl(n set_memberships, o set_memberships, op text)
returns set_memberships language plpgsql security definer set search_path = public, app as $$
declare v_owner uuid;
begin
  if current_setting('app.membership_rpc', true) = 'on' or app.is_platform_admin() then return n; end if;

  if op = 'INSERT' then
    if not (app.has_perm(n.set_id, 'members.approve') or app.is_set_owner(n.set_id)) then
      n.status := 'pending';
      n.is_founder := false;
      n.verification := 'unverified';
      n.approved_by := null; n.approved_at := null;
      n.verified_by := null; n.verified_at := null;
    end if;
    return n;
  end if;

  if n.set_id is distinct from o.set_id or n.user_id is distinct from o.user_id then
    raise exception 'A membership cannot be moved to another set or person.';
  end if;

  select owner_id into v_owner from sets where id = o.set_id;
  if o.user_id = v_owner and auth.uid() is distinct from v_owner
     and (n.status is distinct from o.status or n.is_founder is distinct from o.is_founder) then
    raise exception 'The set owner cannot be suspended or removed.';
  end if;

  -- Self-edits are policed by guard_membership_self_edit; the owner may do anything else.
  if o.user_id = auth.uid() or app.is_set_owner(o.set_id) then return n; end if;

  if n.status is distinct from o.status then
    if n.status in ('active', 'rejected') and o.status = 'pending'
       and not app.has_perm(o.set_id, 'members.approve') then
      raise exception 'You do not have permission to approve members.';
    elsif (n.status = 'suspended' or (o.status = 'suspended' and n.status = 'active'))
       and not app.has_perm(o.set_id, 'members.suspend') then
      raise exception 'You do not have permission to suspend members.';
    elsif n.status = 'removed' and not app.has_perm(o.set_id, 'members.remove') then
      raise exception 'You do not have permission to remove members.';
    elsif n.status = 'active' and o.status in ('removed', 'rejected', 'left')
       and not app.has_perm(o.set_id, 'members.approve') then
      raise exception 'You do not have permission to re-admit members.';
    end if;
  end if;
  return n;
end $$;

create or replace function app.trg_guard_membership_admin()
returns trigger language plpgsql security invoker set search_path = public, app as $$
begin
  if current_user <> 'authenticated' then return new; end if;
  return app.guard_membership_admin_impl(new, case when tg_op = 'UPDATE' then old else null end, tg_op);
end $$;
drop trigger if exists trg_guard_membership_admin_edit on set_memberships;
create trigger trg_guard_membership_admin_edit before insert or update on set_memberships
  for each row execute function app.trg_guard_membership_admin();

-- ------------------------------------------------------------- 4. sets ----
create or replace function app.guard_set_impl(n sets, o sets)
returns sets language plpgsql security definer set search_path = public, app as $$
begin
  if app.is_platform_admin() then return n; end if;
  if n.owner_id is distinct from o.owner_id then
    raise exception 'Ownership can only be transferred through an ownership transfer.';
  end if;
  if n.institution_id is distinct from o.institution_id or n.created_by is distinct from o.created_by
     or n.verified_at is distinct from o.verified_at or n.verified_by is distinct from o.verified_by
     or n.member_count is distinct from o.member_count then
    raise exception 'That field can only be changed by SetHub support.';
  end if;
  if n.status is distinct from o.status then
    -- Verification status is decided by SetHub (see 0036), never by the set itself.
    raise exception 'Only SetHub can change a set''s verification status.';
  end if;
  if n.archived_at is distinct from o.archived_at and not app.is_set_owner(o.id) then
    raise exception 'Only the set owner can archive or reactivate the set.';
  end if;
  return n;
end $$;

create or replace function app.trg_guard_set()
returns trigger language plpgsql security invoker set search_path = public, app as $$
begin
  if current_user <> 'authenticated' then return new; end if;
  return app.guard_set_impl(new, old);
end $$;
drop trigger if exists trg_guard_set_edit on sets;
create trigger trg_guard_set_edit before update on sets
  for each row execute function app.trg_guard_set();

-- ------------------------------------- 5. groups / channels / departments --
create or replace function app.guard_group_member_impl(n group_members, o group_members, op text)
returns group_members language plpgsql security definer set search_path = public, app as $$
declare g groups;
begin
  select * into g from groups where id = n.group_id;
  if not found then raise exception 'Group not found.'; end if;
  if app.has_perm(g.set_id, 'groups.manage', g.department_id) or app.is_set_owner(g.set_id) then
    return n;
  end if;
  if op = 'INSERT' then
    if g.visibility <> 'public' or g.archived_at is not null then
      raise exception 'This group is private — ask a group admin to add you.';
    end if;
    if g.department_id is not null and not app.is_department_member(g.department_id) then
      raise exception 'This group is for department members only.';
    end if;
    n.role := 'member';
    n.status := 'active';
    return n;
  end if;
  if n.role is distinct from o.role or n.group_id is distinct from o.group_id
     or n.membership_id is distinct from o.membership_id
     or (n.status is distinct from o.status and n.status not in ('removed', 'declined')) then
    raise exception 'Only a group admin can change that.';
  end if;
  return n;
end $$;

create or replace function app.trg_guard_group_member()
returns trigger language plpgsql security invoker set search_path = public, app as $$
begin
  if current_user <> 'authenticated' then return new; end if;
  return app.guard_group_member_impl(new, case when tg_op = 'UPDATE' then old else null end, tg_op);
end $$;
drop trigger if exists trg_guard_group_member_edit on group_members;
create trigger trg_guard_group_member_edit before insert or update on group_members
  for each row execute function app.trg_guard_group_member();

create or replace function app.guard_channel_member_impl(n channel_members, o channel_members, op text)
returns channel_members language plpgsql security definer set search_path = public, app as $$
declare c channels;
begin
  select * into c from channels where id = n.channel_id;
  if not found then raise exception 'Channel not found.'; end if;
  if app.has_perm(c.set_id, 'channels.edit', c.department_id) or app.is_set_owner(c.set_id)
     or (c.department_id is not null and app.is_department_admin(c.department_id)) then
    return n;
  end if;
  if op = 'INSERT' then
    if not app.can_view_channel(n.channel_id) then
      raise exception 'You cannot join this channel.';
    end if;
    if n.role is distinct from 'member' and not (n.role = 'owner' and c.created_by = auth.uid()) then
      n.role := 'member';
    end if;
    return n;
  end if;
  if n.channel_id is distinct from o.channel_id or n.membership_id is distinct from o.membership_id
     or n.role is distinct from o.role then
    raise exception 'Only a channel admin can change that.';
  end if;
  return n;
end $$;

create or replace function app.trg_guard_channel_member()
returns trigger language plpgsql security invoker set search_path = public, app as $$
begin
  if current_user <> 'authenticated' then return new; end if;
  return app.guard_channel_member_impl(new, case when tg_op = 'UPDATE' then old else null end, tg_op);
end $$;
drop trigger if exists trg_guard_channel_member_edit on channel_members;
create trigger trg_guard_channel_member_edit before insert or update on channel_members
  for each row execute function app.trg_guard_channel_member();

create or replace function app.guard_department_member_impl(n department_memberships, o department_memberships, op text)
returns department_memberships language plpgsql security definer set search_path = public, app as $$
declare d set_departments;
begin
  select * into d from set_departments where id = n.department_id;
  if not found then raise exception 'Department not found.'; end if;
  if app.is_department_admin(d.id) or app.has_perm(d.set_id, 'departments.manage_members', d.id)
     or app.is_set_owner(d.set_id) then
    return n;
  end if;
  if op = 'INSERT' then
    raise exception 'Use the Join button on the department page.';
  end if;
  if n.department_id is distinct from o.department_id or n.membership_id is distinct from o.membership_id
     or n.role is distinct from o.role or n.status is distinct from o.status
     or n.approved_by is distinct from o.approved_by then
    raise exception 'Only a department admin can change that.';
  end if;
  return n;
end $$;

create or replace function app.trg_guard_department_member()
returns trigger language plpgsql security invoker set search_path = public, app as $$
begin
  if current_user <> 'authenticated' then return new; end if;
  return app.guard_department_member_impl(new, case when tg_op = 'UPDATE' then old else null end, tg_op);
end $$;
drop trigger if exists trg_guard_department_member_edit on department_memberships;
create trigger trg_guard_department_member_edit before insert or update on department_memberships
  for each row execute function app.trg_guard_department_member();

-- --------------------------------------------------------- 6. payments ----
create or replace function app.guard_payment_impl(n payments)
returns payments language plpgsql security definer set search_path = public, app as $$
begin
  if n.amount is null or n.amount <= 0 or n.amount > 1000000000 then
    raise exception 'Enter a valid amount.';
  end if;
  if app.has_perm(n.set_id, 'finance.payments_confirm', n.department_id) or app.is_set_owner(n.set_id) then
    n.created_by := coalesce(n.created_by, auth.uid());
    return n;
  end if;
  if n.membership_id is distinct from app.membership_id(n.set_id) then
    raise exception 'You can only record your own payments.';
  end if;
  if n.status not in ('pending', 'submitted') then n.status := 'submitted'; end if;
  n.confirmed_by := null;
  n.confirmed_at := null;
  n.rejected_reason := null;
  n.created_by := auth.uid();
  return n;
end $$;

create or replace function app.trg_guard_payment()
returns trigger language plpgsql security invoker set search_path = public, app as $$
begin
  if current_user <> 'authenticated' then return new; end if;
  return app.guard_payment_impl(new);
end $$;
drop trigger if exists trg_guard_payment_insert on payments;
create trigger trg_guard_payment_insert before insert on payments
  for each row execute function app.trg_guard_payment();

-- --------------------------------------------------------- 7. messages ----
create or replace function app.trg_guard_message()
returns trigger language plpgsql security invoker set search_path = public, app as $$
begin
  if current_user <> 'authenticated' then return new; end if;
  if new.channel_id is distinct from old.channel_id or new.membership_id is distinct from old.membership_id
     or new.author_id is distinct from old.author_id or new.created_at is distinct from old.created_at then
    raise exception 'A message cannot be moved or re-attributed.';
  end if;
  return new;
end $$;
drop trigger if exists trg_guard_message_edit on messages;
create trigger trg_guard_message_edit before update on messages
  for each row execute function app.trg_guard_message();

-- Helpers are internal: nobody calls them over REST.
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'app' and p.proname like 'guard\_%\_impl' loop
    execute format('revoke all on function %s from public, anon', f.sig);
    execute format('grant execute on function %s to authenticated', f.sig);
  end loop;
end $$;

-- ------------------------------------------------- 8. spoofing fixes ----
drop policy if exists dm_threads_rw on direct_threads;
create policy dm_threads_rw on direct_threads for all to authenticated
  using (exists (select 1 from set_memberships m
                  where m.id in (direct_threads.member_a, direct_threads.member_b) and m.user_id = auth.uid()))
  with check (app.is_set_member(set_id)
    and exists (select 1 from set_memberships m
                 where m.id in (direct_threads.member_a, direct_threads.member_b)
                   and m.user_id = auth.uid() and m.set_id = direct_threads.set_id)
    and (select count(*) from set_memberships m
          where m.id in (direct_threads.member_a, direct_threads.member_b)
            and m.set_id = direct_threads.set_id and m.status = 'active') = 2);

drop policy if exists activity_insert on activity_feed;
create policy activity_insert on activity_feed for insert to authenticated
  with check (app.is_set_member(set_id) and actor_id = auth.uid());

create or replace function public.log_audit(p_set uuid, p_action text, p_entity_type text default null,
  p_entity_id uuid default null, p_label text default null, p_summary text default null,
  p_dept uuid default null, p_before jsonb default null, p_after jsonb default null)
returns bigint language plpgsql security definer set search_path = public, app as $$
declare v_id bigint; v_name text;
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  if p_set is not null and not (app.is_set_member(p_set) or app.is_set_owner(p_set)) then
    raise exception 'You are not a member of this set.';
  end if;
  select display_name into v_name from profiles where id = auth.uid();
  insert into audit_log (set_id, department_id, actor_id, actor_name, action, entity_type,
                         entity_id, entity_label, summary, before_data, after_data)
  values (p_set, p_dept, auth.uid(), v_name, left(p_action, 80), left(p_entity_type, 60), p_entity_id,
          left(p_label, 200), left(p_summary, 1000), p_before, p_after)
  returning id into v_id;
  return v_id;
end $$;

-- ------------------------------------------------- 9. grants / paths ----
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.prosecdef and p.proname <> 'preview_invite'
  loop
    execute format('revoke execute on function %s from anon, public', f.sig);
    execute format('grant execute on function %s to authenticated', f.sig);
  end loop;
end $$;

do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'app' and p.proname in ('birthday_in_year', 'next_birthday', 'lagos_today')
  loop
    execute format('alter function %s set search_path = public, app', f.sig);
  end loop;
end $$;

-- ------------------------------------------------- 10. reorderable lists --
-- SECURITY INVOKER: every UPDATE runs under the caller's own RLS, so this adds
-- no new authority — it just makes the reorder atomic.
create or replace function public.reorder_items(p_kind text, p_ids uuid[])
returns integer language plpgsql security invoker set search_path = public, app as $$
declare n int; expected int := coalesce(array_length(p_ids, 1), 0);
begin
  if expected = 0 then return 0; end if;
  if expected > 300 then raise exception 'Too many items to reorder at once.'; end if;
  if (select count(distinct x) from unnest(p_ids) x) <> expected then
    raise exception 'Each item can only appear once.';
  end if;

  if p_kind = 'house' then
    update institution_houses t set sort_order = o.ord from unnest(p_ids) with ordinality o(id, ord) where t.id = o.id;
  elsif p_kind = 'hostel' then
    update institution_hostels t set sort_order = o.ord from unnest(p_ids) with ordinality o(id, ord) where t.id = o.id;
  elsif p_kind = 'exco_position' then
    update exco_positions t set rank = o.ord * 10 from unnest(p_ids) with ordinality o(id, ord) where t.id = o.id;
  elsif p_kind = 'role' then
    update set_roles t set rank = o.ord * 10 from unnest(p_ids) with ordinality o(id, ord)
     where t.id = o.id and not t.is_owner_role;
  elsif p_kind = 'link' then
    update useful_links t set sort_order = o.ord from unnest(p_ids) with ordinality o(id, ord) where t.id = o.id;
  elsif p_kind = 'election_position' then
    update election_positions t set sort_order = o.ord from unnest(p_ids) with ordinality o(id, ord) where t.id = o.id;
  else
    raise exception 'Unknown list: %', p_kind;
  end if;

  get diagnostics n = row_count;
  if n <> expected then
    raise exception 'You do not have permission to reorder this list.';
  end if;
  return n;
end $$;
revoke all on function public.reorder_items(text, uuid[]) from public, anon;
grant execute on function public.reorder_items(text, uuid[]) to authenticated;

-- --------------------------------------- 11. social sign-in profile fill ----
-- Google sends given_name/family_name/picture; Apple sends a full name only on
-- the very first sign-in (sometimes none at all). Email sign-up sends
-- first_name/last_name/phone. Fill whatever we get; the app asks for anything
-- missing on /welcome.
create or replace function app.handle_new_user()
returns trigger language plpgsql security definer set search_path = public, app as $$
declare
  m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_full text := btrim(coalesce(m->>'full_name', m->>'name', ''));
  v_first text;
  v_last text;
begin
  v_first := nullif(btrim(coalesce(m->>'first_name', m->>'given_name', '')), '');
  v_last  := nullif(btrim(coalesce(m->>'last_name', m->>'family_name', '')), '');
  if v_first is null and v_full <> '' then v_first := split_part(v_full, ' ', 1); end if;
  if v_last is null and position(' ' in v_full) > 0 then
    v_last := nullif(btrim(substr(v_full, position(' ' in v_full) + 1)), '');
  end if;

  insert into profiles (id, email, first_name, last_name, avatar_url, phone)
  values (
    new.id, new.email,
    left(v_first, 60), left(v_last, 60),
    nullif(coalesce(m->>'avatar_url', m->>'picture'), ''),
    coalesce(new.phone, nullif(left(btrim(m->>'phone'), 30), ''))
  )
  on conflict (id) do update set email = excluded.email;

  insert into profile_privacy (user_id) values (new.id) on conflict do nothing;
  insert into notification_preferences (user_id) values (new.id) on conflict do nothing;
  return new;
end $$;
