-- 0106: SetHub admins hear about new sets too, and get a searchable log of every
-- request and of what admins did.

-- A member starts a set: whoever verifies sets hears about it. Sets made by a
-- SetHub admin don't notify the team.
create or replace function app.trg_platform_new_set()
returns trigger language plpgsql security definer set search_path = public, app, extensions as $$
begin
  if new.created_by is null or app.is_platform_team(new.created_by) then return null; end if;
  perform app.notify_platform_admins('platform.new_set', 'New set: ' || app.set_label(new.id),
    'Not verified yet. Open Sets & requests to see who started it.',
    '/platform/sets?show=sets&q=' || replace(replace(replace(replace(new.name, '%', '%25'), '&', '%26'), '#', '%23'), ' ', '%20'), 'normal', new.created_by, 'sets', new.id);
  return null;
exception when others then
  raise warning 'trg_platform_new_set: %', sqlerrm; -- never stop someone creating a set
  return null;
end $$;
revoke execute on function app.trg_platform_new_set() from public, anon, authenticated;
drop trigger if exists platform_new_set on public.sets;
create trigger platform_new_set after insert on public.sets for each row execute function app.trg_platform_new_set();

-- Every request, waiting or decided. Each kind needs the permission to act on it.
create or replace function public.platform_request_log(p_q text default '', p_kind text default '', p_status text default '', p_limit int default 20, p_offset int default 0)
returns table (id uuid, kind text, title text, detail text, asked_by text, created_at timestamptz, state text, status text, decided_by text, decided_at timestamptz, note text, total bigint)
language plpgsql stable security definer set search_path = public, app as $$
#variable_conflict use_column
declare
  v_q text := '%' || replace(replace(replace(btrim(coalesce(p_q, '')), '\', '\\'), '%', '\%'), '_', '\_') || '%';
  v_verify boolean := app.platform_can('sets.verify'); v_schools boolean := app.platform_can('schools.manage'); v_delete boolean := app.platform_can('sets.delete');
begin
  if not (v_verify or v_schools or v_delete) then raise exception 'You don''t have access to requests.'; end if;
  return query
  with r as (
    select v.id, 'verification' as kind, app.set_label(v.set_id) as title, v.role_in_set as detail, v.submitted_by as by_id, v.created_at,
           case v.status when 'pending' then 'waiting' when 'approved' then 'approved' when 'withdrawn' then 'withdrawn' else 'declined' end as state,
           v.status, v.reviewer_id as reviewer, v.reviewed_at as decided_at, v.review_note as note
      from set_verification_requests v where v_verify
    union all
    select v.id, 'school', v.name, concat_ws(', ', nullif(v.city, ''), nullif(v.state, ''), nullif(v.country, '')), v.submitted_by, v.created_at,
           case v.status::text when 'verified' then 'approved' when 'rejected' then 'declined' else 'waiting' end, v.status::text, v.reviewed_by, v.reviewed_at, v.review_note
      from school_recommendations v where v_schools
    union all
    select v.id, 'report', app.set_label(v.set_id), replace(v.kind, '_', ' '), v.reporter_id, v.created_at,
           case v.status when 'open' then 'waiting' when 'resolved' then 'approved' else 'declined' end, v.status, v.resolved_by, v.resolved_at, v.resolution_note
      from set_reports v where v_verify
    union all
    select v.id, 'deletion', concat_ws(' · ', v.institution_name, v.set_name), v.reason, v.requested_by, v.created_at,
           case v.status when 'pending' then 'waiting' when 'approved' then 'approved' when 'cancelled' then 'withdrawn' else 'declined' end, v.status, v.reviewed_by, v.reviewed_at, v.review_note
      from set_deletion_requests v where v_delete
  )
  select r.id, r.kind, coalesce(r.title, 'A set that has since been deleted')::text, r.detail::text, a.display_name::text, r.created_at, r.state, r.status, b.display_name::text, r.decided_at, r.note::text, count(*) over ()
    from r left join profiles a on a.id = r.by_id left join profiles b on b.id = r.reviewer
   where (coalesce(p_kind, '') = '' or r.kind = p_kind) and (coalesce(p_status, '') = '' or r.state = p_status)
     and (coalesce(r.title, '') ilike v_q or coalesce(a.display_name, '') ilike v_q or coalesce(r.detail, '') ilike v_q)
   order by r.created_at desc, r.id limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0);
end $$;

-- What admins did. Same rows as platform_activity, with search, a filter and pages.
create or replace function public.platform_admin_log(p_q text default '', p_type text default '', p_limit int default 20, p_offset int default 0)
returns table (id bigint, created_at timestamptz, actor_name text, action text, entity_label text, summary text, set_label text, total bigint)
language plpgsql stable security definer set search_path = public, app as $$
#variable_conflict use_column
declare v_q text := '%' || replace(replace(replace(btrim(coalesce(p_q, '')), '\', '\\'), '%', '\%'), '_', '\_') || '%';
begin
  if not app.platform_can('team.manage') then raise exception 'You don''t have access to the activity log.'; end if;
  return query
  with r as (
    select a.id, a.created_at, a.actor_name::text as actor_name, a.action::text as action, a.entity_label::text as entity_label, a.summary::text as summary,
           case when a.set_id is not null then app.set_label(a.set_id) end as set_label
      from audit_log a
     where (a.action like 'platform.%'
            or (exists (select 1 from platform_admins pa where pa.user_id = a.actor_id)
                and not exists (select 1 from set_memberships m where m.set_id = a.set_id and m.user_id = a.actor_id and m.status = 'active')))
       and not exists (select 1 from sets s where s.id = a.set_id and s.created_at = a.created_at))
  select r.id, r.created_at, r.actor_name, r.action, r.entity_label, r.summary, r.set_label, count(*) over () from r
   where case coalesce(p_type, '') when '' then true when 'opened' then r.action = 'platform.set_opened' when 'team' then r.action like 'platform.admin%'
              when 'sets' then r.action in ('platform.set_created', 'platform.set_deleted') when 'schools' then r.action like 'platform.school%'
              when 'inside' then r.action not like 'platform.%' else false end
     and (coalesce(r.actor_name, '') ilike v_q or coalesce(r.entity_label, '') ilike v_q or coalesce(r.set_label, '') ilike v_q or coalesce(r.summary, '') ilike v_q)
   order by r.id desc limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0);
end $$;

revoke execute on function public.platform_request_log(text, text, text, int, int), public.platform_admin_log(text, text, int, int) from public, anon;
grant execute on function public.platform_request_log(text, text, text, int, int), public.platform_admin_log(text, text, int, int) to authenticated;
