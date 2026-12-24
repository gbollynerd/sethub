-- ============================================================================
-- SetHub — 0101 PLATFORM TEAM
--
-- 1. SetHub admins get named permissions. Until now every row in
--    platform_admins could do everything, including adding more admins.
-- 2. SetHub admins open any set without joining it. They never get a
--    membership, so they don't appear in People, counts, dues, leaderboards or
--    online lists. Private channels, committees' chats, direct messages and
--    ballots still need a membership, so admins can't read those.
-- 3. Create sets (for someone else, or with no owner yet), edit them, delete
--    schools, manage the team, look people up, and see what admins did.
-- ============================================================================

-- ---------------------------------------------------------------- access ---
alter table platform_admins add column if not exists permissions text[] not null default '{}';
alter table platform_admins add column if not exists updated_at timestamptz not null default now();
alter table platform_admins add constraint platform_admins_permissions_known check (permissions <@ array[
  'sets.manage','sets.create','sets.delete','sets.verify','schools.manage','people.view','numbers.view','team.manage']);
-- Whoever is an admin today keeps full access.
update platform_admins set role = 'superadmin';

-- Holds one named permission. 'superadmin' (Full access) holds them all.
create or replace function app.platform_can(p_perm text, p_user uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public, app as $$
  select exists (select 1 from platform_admins pa
                  where pa.user_id = p_user and (pa.role = 'superadmin' or p_perm = any (pa.permissions)));
$$;

-- On the SetHub team at all, whatever they may do.
create or replace function app.is_platform_team(p_user uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public, app as $$
  select exists (select 1 from platform_admins pa where pa.user_id = p_user);
$$;

-- Row security across the app reads this as "may manage every set", so it
-- means exactly that. Narrower admins get only what is opened to them below.
create or replace function app.is_platform_admin(p_user uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public, app as $$
  select app.platform_can('sets.manage', p_user);
$$;

grant execute on function app.platform_can(text, uuid), app.is_platform_team(uuid) to authenticated, anon;

create or replace function public.am_platform_admin()
returns boolean language sql stable security definer set search_path = public, app as $$
  select app.is_platform_team();
$$;

create or replace function public.my_platform_access()
returns jsonb language sql stable security definer set search_path = public, app as $$
  select jsonb_build_object('role', role, 'permissions', permissions) from platform_admins where user_id = auth.uid();
$$;

-- Point each existing admin function at the permission it needs.
do $$
declare r record; d text;
begin
  for r in select * from (values
    ('public.platform_delete_set', 'sets.delete'),
    ('public.platform_decline_set_deletion', 'sets.delete'),
    ('public.platform_set_verification', 'sets.verify'),
    ('public.review_set_verification', 'sets.verify'),
    ('public.resolve_set_report', 'sets.verify'),
    ('public.platform_numbers', 'numbers.view'),
    ('public.review_school_recommendation', 'schools.manage'),
    ('public.approve_school_recommendation', 'schools.manage')
  ) v(fn, perm) loop
    d := pg_get_functiondef(r.fn::regproc);
    if position('app.is_platform_admin()' in d) = 0 then raise exception '% has no admin check to change', r.fn; end if;
    execute replace(d, 'app.is_platform_admin()', format('app.platform_can(%L)', r.perm));
  end loop;
end $$;

create or replace function app.can_manage_institution(p_institution uuid, p_user uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public, app as $$
  select app.platform_can('schools.manage', p_user) or app.is_platform_admin(p_user) or exists (
    select 1 from sets s
     where s.institution_id = p_institution and s.archived_at is null
       and (app.is_set_owner(s.id, p_user) or app.has_perm(s.id, 'settings.manage', null, p_user)));
$$;

-- Only the admins who can act on a queue hear about it.
create or replace function app.notify_platform_admins(
  p_kind text, p_title text, p_body text, p_href text, p_priority text,
  p_actor uuid, p_source_type text, p_source_id uuid)
returns void language plpgsql security definer set search_path = public, app, extensions as $$
declare r record;
  v_perm text := case p_kind
    when 'platform.school_suggestion' then 'schools.manage'
    when 'platform.deletion_request' then 'sets.delete'
    else 'sets.verify' end;
begin
  for r in select user_id from platform_admins where app.platform_can(v_perm, user_id) loop
    perform app.notify_user(r.user_id, null, null, p_kind, p_title, p_body, p_href,
      'shield', p_priority, p_actor, p_source_type, p_source_id, null);
  end loop;
end $$;

-- ------------------------------------------------- open a set, unseen ---
-- True for the signed-in SetHub admin too. Only for themselves: asking about
-- another person still answers from memberships, so nobody mistakes an admin
-- for a member when choosing who to notify or list.
create or replace function app.is_set_member(p_set uuid, p_user uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public, app as $$
  select exists (select 1 from set_memberships m
     where m.set_id = p_set and m.user_id = p_user and m.status = 'active')
    or (p_user = auth.uid() and app.is_platform_admin(p_user));
$$;

create or replace function app.can_read_scope(p_set uuid, p_dept uuid default null, p_user uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public, app as $$
  select app.is_set_member(p_set, p_user)
     and (p_dept is null or app.is_department_member(p_dept, p_user) or app.is_set_owner(p_set, p_user)
          or (p_user = auth.uid() and app.is_platform_admin(p_user)));
$$;

-- ------------------------------------------------------------- policies ---
drop policy if exists platform_admins_select on platform_admins;
drop policy if exists platform_admins_insert on platform_admins;
drop policy if exists platform_admins_update on platform_admins;
drop policy if exists platform_admins_delete on platform_admins;
drop policy if exists platform_admins_read on platform_admins;
drop policy if exists platform_admins_write on platform_admins;
-- Changes go through platform_save_admin / platform_remove_admin only.
create policy platform_admins_select on platform_admins for select to authenticated
  using (user_id = (select auth.uid()) or (select app.platform_can('team.manage')));

do $$
declare t text;
begin
  foreach t in array array['institutions','institution_departments','institution_faculties','institution_prefect_positions'] loop
    execute format('drop policy if exists %I on %I', t || '_insert', t);
    execute format('drop policy if exists %I on %I', t || '_update', t);
    execute format('drop policy if exists %I on %I', t || '_delete', t);
    execute format('create policy %I on %I for insert to authenticated with check ((select app.platform_can(''schools.manage'')))', t || '_insert', t);
    execute format('create policy %I on %I for update to authenticated using ((select app.platform_can(''schools.manage''))) with check ((select app.platform_can(''schools.manage'')))', t || '_update', t);
    -- Schools are deleted through platform_delete_school, which checks for sets first.
    if t <> 'institutions' then
      execute format('create policy %I on %I for delete to authenticated using ((select app.platform_can(''schools.manage'')))', t || '_delete', t);
    end if;
  end loop;
end $$;

drop policy if exists school_recs_own on school_recommendations;
create policy school_recs_own on school_recommendations for select
  using (submitted_by = (select auth.uid()) or (select app.platform_can('schools.manage')));
drop policy if exists school_recs_admin on school_recommendations;
create policy school_recs_admin on school_recommendations for update to authenticated
  using ((select app.platform_can('schools.manage'))) with check ((select app.platform_can('schools.manage')));

-- What each narrower admin needs to read for their part of the console.
create policy sets_platform_team on sets for select to authenticated using ((select app.is_platform_team()));
create policy set_verif_platform on set_verification_requests for select to authenticated using ((select app.platform_can('sets.verify')));
create policy set_reports_platform on set_reports for select to authenticated using ((select app.platform_can('sets.verify')));
create policy set_vouches_platform on set_vouches for select to authenticated using ((select app.platform_can('sets.verify')));
create policy set_deletion_platform on set_deletion_requests for select to authenticated using ((select app.platform_can('sets.delete')));
create policy profiles_platform on profiles for select to authenticated
  using ((select app.platform_can('people.view')) or (select app.platform_can('sets.verify')));

drop policy if exists "branding school crests write" on storage.objects;
drop policy if exists "branding school crests update" on storage.objects;
drop policy if exists "branding school crests delete" on storage.objects;
create policy "branding school crests write" on storage.objects for insert to authenticated
  with check (bucket_id = 'branding' and (storage.foldername(name))[1] = 'schools' and app.platform_can('schools.manage'));
create policy "branding school crests update" on storage.objects for update to authenticated
  using (bucket_id = 'branding' and (storage.foldername(name))[1] = 'schools' and app.platform_can('schools.manage'))
  with check (bucket_id = 'branding' and (storage.foldername(name))[1] = 'schools' and app.platform_can('schools.manage'));
create policy "branding school crests delete" on storage.objects for delete to authenticated
  using (bucket_id = 'branding' and (storage.foldername(name))[1] = 'schools' and app.platform_can('schools.manage'));

-- --------------------------------------------------------------- record ---
-- What admins do outside any one set. set_id stays empty, so a set's own
-- audit log doesn't show it; platform_activity does.
create or replace function app.platform_log(p_action text, p_type text, p_id uuid, p_label text, p_summary text default null)
returns void language sql security definer set search_path = public, app as $$
  insert into audit_log (set_id, actor_id, actor_name, action, entity_type, entity_id, entity_label, summary)
  values (null, auth.uid(), (select display_name from profiles where id = auth.uid()),
          p_action, p_type, p_id, left(p_label, 200), left(p_summary, 1000));
$$;
revoke execute on function app.platform_log(text, text, uuid, text, text) from public, anon, authenticated;

create or replace function app.set_label(p_set uuid)
returns text language sql stable security definer set search_path = public, app as $$
  select i.name || ' · ' || s.name from sets s join institutions i on i.id = s.institution_id where s.id = p_set;
$$;
revoke execute on function app.set_label(uuid) from public, anon, authenticated;

do $$
declare d text; n text;
begin
  d := pg_get_functiondef('public.platform_delete_set'::regproc);
  n := replace(d, '  delete from sets where id = p_set;',
    '  perform app.platform_log(''platform.set_deleted'', ''set'', p_set, app.set_label(p_set), btrim(p_reason));' || chr(10) || '  delete from sets where id = p_set;');
  if n = d then raise exception 'platform_delete_set not patched'; end if;
  execute n;
end $$;

-- Opening a set is recorded, at most twice a day per admin and set.
create or replace function public.platform_opened_set(p_set uuid)
returns void language plpgsql security definer set search_path = public, app as $$
begin
  if not app.is_platform_admin() then return; end if;
  if exists (select 1 from audit_log where actor_id = auth.uid() and action = 'platform.set_opened'
              and entity_id = p_set and created_at > now() - interval '12 hours') then return; end if;
  perform app.platform_log('platform.set_opened', 'set', p_set, app.set_label(p_set));
end $$;

create or replace function public.platform_activity(p_limit int default 50, p_before bigint default null)
returns table (id bigint, created_at timestamptz, actor_name text, action text, entity_label text, summary text, set_label text)
language plpgsql stable security definer set search_path = public, app as $$
begin
  if not app.platform_can('team.manage') then raise exception 'You don''t have access to the activity log.'; end if;
  return query
    select a.id, a.created_at, a.actor_name, a.action, a.entity_label, a.summary,
           case when a.set_id is not null then app.set_label(a.set_id) end
      from audit_log a
     where (p_before is null or a.id < p_before)
       and (a.action like 'platform.%'
            or (exists (select 1 from platform_admins pa where pa.user_id = a.actor_id)
                and not exists (select 1 from set_memberships m where m.set_id = a.set_id and m.user_id = a.actor_id and m.status = 'active')))
       -- Skip the default roles, positions and channels written as a set is created.
       and not exists (select 1 from sets s where s.id = a.set_id and s.created_at = a.created_at)
     order by a.id desc limit least(greatest(p_limit, 1), 200);
end $$;

-- ----------------------------------------------------------------- sets ---
-- A set can start with no owner: everything is seeded except a membership.
do $$
declare d text; n text;
begin
  d := pg_get_functiondef('app.seed_set_defaults'::regproc);
  n := replace(d, '  insert into set_memberships (set_id, user_id, status, is_founder',
    '  if p_owner is null then return; end if;' || chr(10) || chr(10) || '  insert into set_memberships (set_id, user_id, status, is_founder');
  if n = d then raise exception 'seed_set_defaults not patched'; end if;
  execute n;

  -- create_set's body, for any owner. create_set itself becomes a wrapper.
  d := pg_get_functiondef('public.create_set'::regproc);
  n := replace(d, 'FUNCTION public.create_set(', 'FUNCTION app.create_set_for(p_owner uuid, ');
  n := replace(n, 'if auth.uid() is null then raise exception ''authentication required''; end if;', '');
  n := replace(n, 'v_departments, auth.uid(), auth.uid(), ''pending''', 'v_departments, p_owner, auth.uid(), ''pending''');
  n := replace(n, 'app.seed_set_defaults(v_set, auth.uid())', 'app.seed_set_defaults(v_set, p_owner)');
  n := replace(n, 'perform log_audit(', 'perform app.audit_write(');
  if position('p_owner, auth.uid(), ''pending''' in n) = 0 or position('seed_set_defaults(v_set, p_owner)' in n) = 0 then
    raise exception 'create_set not patched';
  end if;
  execute n;
end $$;
revoke execute on function app.create_set_for(uuid, uuid, int, text, text, text, boolean) from public, anon, authenticated;

create or replace function public.create_set(
  p_institution_id uuid, p_graduation_year integer, p_name text default null,
  p_programme_level text default 'main', p_description text default null, p_departments_enabled boolean default null)
returns uuid language plpgsql security definer set search_path = public, app as $$
begin
  if auth.uid() is null then raise exception 'authentication required'; end if;
  return app.create_set_for(auth.uid(), p_institution_id, p_graduation_year, p_name, p_programme_level, p_description, p_departments_enabled);
end $$;

-- Make an account the owner, adding them to the set if they aren't in it.
create or replace function app.put_owner(p_set uuid, p_user uuid, p_reason text)
returns void language plpgsql security definer set search_path = public, app as $$
declare v_from uuid; v_role uuid; v_m uuid;
begin
  select owner_id into v_from from sets where id = p_set for update;
  if not found then raise exception 'Set not found.'; end if;
  if v_from = p_user then raise exception 'They already own this set.'; end if;

  perform set_config('app.membership_rpc', 'on', true);
  insert into set_memberships (set_id, user_id, status, is_founder, verification, approved_at, approved_by, verified_at)
  values (p_set, p_user, 'active', v_from is null, 'verified', now(), auth.uid(), now())
  on conflict (set_id, user_id) do update set status = 'active'
  returning id into v_m;

  update sets set owner_id = p_user where id = p_set;
  insert into set_ownership_transfers (set_id, from_user, to_user, reason, accepted_at, created_by)
  values (p_set, v_from, p_user, btrim(p_reason), now(), auth.uid());

  select id into v_role from set_roles where set_id = p_set and is_owner_role;
  if v_role is not null then
    delete from member_roles where role_id = v_role;
    insert into member_roles (membership_id, role_id, status, source) values (v_m, v_role, 'accepted', 'system')
    on conflict (membership_id, role_id) do update set status = 'accepted';
  end if;
  perform app.audit_write(p_set, 'set.ownership_transferred', 'set', p_set, null, btrim(p_reason));
  perform app.notify_user(p_user, p_set, null, 'set.ownership', 'You now own ' || app.set_label(p_set),
    'SetHub made you the owner. You can invite classmates and set everything up under Manage set.',
    '/s/' || p_set::text, 'shield', 'high', auth.uid(), 'sets', p_set, null);
end $$;
revoke execute on function app.put_owner(uuid, uuid, text) from public, anon, authenticated;

create or replace function app.account_by_email(p_email text)
returns uuid language plpgsql stable security definer set search_path = public, app as $$
declare v uuid;
begin
  select id into v from auth.users where lower(email) = lower(btrim(p_email)) and email_confirmed_at is not null;
  if v is null then raise exception 'No SetHub account uses %. Ask them to sign up first, then try again.', btrim(p_email); end if;
  return v;
end $$;
revoke execute on function app.account_by_email(text) from public, anon, authenticated;

create or replace function public.platform_create_set(
  p_institution uuid, p_year int, p_name text default null, p_owner_email text default null, p_verified boolean default false)
returns uuid language plpgsql security definer set search_path = public, app as $$
declare v_set uuid; v_owner uuid; v_name text := nullif(btrim(coalesce(p_name, '')), '');
begin
  if not app.platform_can('sets.create') then raise exception 'You don''t have access to create sets.'; end if;
  if p_year is null or p_year < 1960 or p_year > 2100 then raise exception 'Enter the year the set graduated.'; end if;
  if char_length(coalesce(v_name, '')) > 80 then raise exception 'Keep the name under 80 characters.'; end if;
  if nullif(btrim(coalesce(p_owner_email, '')), '') is not null then v_owner := app.account_by_email(p_owner_email); end if;
  if exists (select 1 from sets where institution_id = p_institution and graduation_year = p_year and programme_level = 'main') then
    raise exception 'That school already has a set for %.', p_year;
  end if;
  v_set := app.create_set_for(null, p_institution, p_year, v_name);
  if v_owner is not null then perform app.put_owner(v_set, v_owner, 'Set created by SetHub'); end if;
  if p_verified then
    update sets set status = 'verified', verified_at = now(), verified_by = auth.uid(), verification_note = 'Created by SetHub' where id = v_set;
  end if;
  perform app.platform_log('platform.set_created', 'set', v_set, app.set_label(v_set), case when v_owner is null then 'No owner yet' end);
  return v_set;
end $$;

create or replace function public.platform_update_set(p_set uuid, p_name text, p_year int, p_join_policy text, p_discoverable boolean)
returns void language plpgsql security definer set search_path = public, app as $$
declare v sets; v_name text := btrim(coalesce(p_name, ''));
begin
  if not app.is_platform_admin() then raise exception 'You don''t have access to edit sets.'; end if;
  select * into v from sets where id = p_set for update;
  if not found then raise exception 'Set not found.'; end if;
  if char_length(v_name) not between 2 and 80 then raise exception 'The name must be 2 to 80 characters.'; end if;
  if p_year is null or p_year < 1960 or p_year > 2100 then raise exception 'Enter the year the set graduated.'; end if;
  if p_join_policy not in ('open', 'request', 'invite_only', 'closed') then raise exception 'Choose how people join.'; end if;
  if exists (select 1 from sets where institution_id = v.institution_id and graduation_year = p_year
              and programme_level = v.programme_level and id <> p_set) then
    raise exception 'That school already has a set for %.', p_year;
  end if;
  update sets set name = v_name, graduation_year = p_year, join_policy = p_join_policy, discoverable = p_discoverable,
    slug = case when p_year = v.graduation_year then v.slug
                else 'class-of-' || p_year || case when v.programme_level = 'main' then '' else '-' || v.programme_level end end
   where id = p_set;
end $$;

create or replace function public.platform_give_set(p_set uuid, p_email text, p_reason text)
returns void language plpgsql security definer set search_path = public, app as $$
begin
  if not app.is_platform_admin() then raise exception 'You don''t have access to change who owns a set.'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 5 then raise exception 'Record why the set is moving (at least 5 characters).'; end if;
  perform app.put_owner(p_set, app.account_by_email(p_email), p_reason);
end $$;

-- -------------------------------------------------------------- schools ---
create or replace function public.platform_delete_school(p_institution uuid, p_reason text)
returns void language plpgsql security definer set search_path = public, app as $$
declare v_name text; v_sets int;
begin
  if not app.platform_can('schools.manage') then raise exception 'You don''t have access to delete schools.'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 5 then raise exception 'Record why the school is being deleted (at least 5 characters).'; end if;
  select name into v_name from institutions where id = p_institution for update;
  if v_name is null then raise exception 'That school no longer exists.'; end if;
  select count(*) into v_sets from sets where institution_id = p_institution;
  if v_sets > 0 then
    raise exception '% has % set%. Delete those first, or hide the school from search instead.', v_name, v_sets, case when v_sets = 1 then '' else 's' end;
  end if;
  if exists (select 1 from projects where institution_id = p_institution) then
    raise exception '% has school projects on record. Hide it from search instead.', v_name;
  end if;
  perform app.platform_log('platform.school_deleted', 'school', p_institution, v_name, btrim(p_reason));
  delete from institutions where id = p_institution;
end $$;

-- ----------------------------------------------------------------- team ---
create or replace function public.platform_team()
returns table (user_id uuid, display_name text, email text, avatar_url text, role text, permissions text[],
               added_at timestamptz, added_by text, last_sign_in timestamptz, sets_joined int)
language plpgsql stable security definer set search_path = public, app as $$
begin
  if not app.platform_can('team.manage') then raise exception 'You don''t have access to the team.'; end if;
  return query
    select pa.user_id, coalesce(p.display_name, 'Admin')::text, u.email::text, p.avatar_url::text, pa.role, pa.permissions,
           pa.created_at, (select g.display_name::text from profiles g where g.id = pa.granted_by), u.last_sign_in_at,
           (select count(*)::int from set_memberships m where m.user_id = pa.user_id and m.status = 'active')
      from platform_admins pa join auth.users u on u.id = pa.user_id left join profiles p on p.id = pa.user_id
     order by (pa.role = 'superadmin') desc, pa.created_at;
end $$;

-- Add an admin or change what one may do. Nobody can change their own access,
-- hand out access they don't have, or touch a Full access admin without being one.
create or replace function public.platform_save_admin(p_email text, p_full boolean, p_permissions text[])
returns void language plpgsql security definer set search_path = public, app as $$
declare v_user uuid; v_me_full boolean; v_old platform_admins; v_new boolean; v_perms text[] := coalesce(p_permissions, '{}'); v_p text;
begin
  if not app.platform_can('team.manage') then raise exception 'You don''t have access to manage the team.'; end if;
  v_user := app.account_by_email(p_email);
  if v_user = auth.uid() then raise exception 'You can''t change your own access. Ask another Full access admin.'; end if;
  select role = 'superadmin' into v_me_full from platform_admins where user_id = auth.uid();
  select * into v_old from platform_admins where user_id = v_user for update;
  v_new := not found;
  if not v_me_full then
    if p_full or v_old.role = 'superadmin' then raise exception 'Only a Full access admin can do that.'; end if;
    foreach v_p in array v_perms loop
      if not app.platform_can(v_p) then raise exception 'You can only give access that you have yourself.'; end if;
    end loop;
  end if;
  if not p_full and cardinality(v_perms) = 0 then raise exception 'Choose at least one thing they can do.'; end if;
  insert into platform_admins (user_id, role, permissions, granted_by)
  values (v_user, case when p_full then 'superadmin' else 'admin' end, case when p_full then '{}' else v_perms end, auth.uid())
  on conflict (user_id) do update set role = excluded.role, permissions = excluded.permissions, updated_at = now();
  perform app.platform_log(case when v_new then 'platform.admin_added' else 'platform.admin_changed' end, 'admin', v_user,
    lower(btrim(p_email)), case when p_full then 'Full access' else array_to_string(v_perms, ', ') end);
  if v_new then
    perform app.notify_user(v_user, null, null, 'platform.admin_added', 'You''re now a SetHub admin',
      'Open SetHub admin to see what you can manage.', '/platform', 'shield', 'high', auth.uid(), 'platform_admins', v_user, null);
  end if;
end $$;

create or replace function public.platform_remove_admin(p_user uuid)
returns void language plpgsql security definer set search_path = public, app as $$
declare v_role text; v_email text;
begin
  if not app.platform_can('team.manage') then raise exception 'You don''t have access to manage the team.'; end if;
  if p_user = auth.uid() then raise exception 'You can''t remove yourself. Ask another Full access admin.'; end if;
  select role into v_role from platform_admins where user_id = p_user for update;
  if v_role is null then raise exception 'They aren''t a SetHub admin.'; end if;
  if v_role = 'superadmin' and not exists (select 1 from platform_admins where user_id = auth.uid() and role = 'superadmin') then
    raise exception 'Only a Full access admin can do that.';
  end if;
  select email into v_email from auth.users where id = p_user;
  delete from platform_admins where user_id = p_user;
  perform app.platform_log('platform.admin_removed', 'admin', p_user, v_email);
end $$;

-- --------------------------------------------------------------- people ---
create or replace function public.platform_people(p_q text default '', p_limit int default 25, p_offset int default 0)
returns table (user_id uuid, display_name text, email text, avatar_url text, joined_at timestamptz, last_sign_in timestamptz,
               is_admin boolean, sets jsonb, total bigint)
language plpgsql stable security definer set search_path = public, app as $$
declare v_q text := '%' || replace(replace(replace(btrim(coalesce(p_q, '')), '\', '\\'), '%', '\%'), '_', '\_') || '%';
begin
  if not app.platform_can('people.view') then raise exception 'You don''t have access to look people up.'; end if;
  return query
    select u.id, coalesce(p.display_name, '')::text, u.email::text, p.avatar_url::text, u.created_at, u.last_sign_in_at,
           exists (select 1 from platform_admins pa where pa.user_id = u.id),
           (select coalesce(jsonb_agg(jsonb_build_object('set_id', s.id, 'membership_id', m.id, 'label', i.name || ' · ' || s.name,
                     'status', m.status, 'owner', s.owner_id = u.id) order by m.joined_at), '[]'::jsonb)
              from set_memberships m join sets s on s.id = m.set_id join institutions i on i.id = s.institution_id
             where m.user_id = u.id and m.status in ('active', 'pending', 'suspended')),
           count(*) over ()
      from auth.users u left join profiles p on p.id = u.id
     where p.display_name ilike v_q or u.email ilike v_q
     order by u.created_at desc limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0);
end $$;

-- Signed-in people only; each function checks access itself.
do $$
declare f text;
begin
  foreach f in array array['my_platform_access()', 'platform_opened_set(uuid)', 'platform_activity(int, bigint)',
    'platform_create_set(uuid, int, text, text, boolean)', 'platform_update_set(uuid, text, int, text, boolean)',
    'platform_give_set(uuid, text, text)', 'platform_delete_school(uuid, text)', 'platform_team()',
    'platform_save_admin(text, boolean, text[])', 'platform_remove_admin(uuid)', 'platform_people(text, int, int)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- The set dashboard opens for a visiting admin (their personal figures are 0).
do $$
declare d text; old text := 'if v_membership is null then raise exception';
begin
  d := pg_get_functiondef('public.set_dashboard(uuid,uuid)'::regprocedure);
  if position(old in d) = 0 then raise exception '0101: set_dashboard has changed'; end if;
  execute replace(d, old, 'if v_membership is null and not app.is_platform_admin() then raise exception');
end $$;
