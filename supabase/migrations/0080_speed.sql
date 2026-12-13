-- 0080: speed.
--
-- 1. Row-level security: every policy that called auth.uid() directly now
--    calls (select auth.uid()). Same result, but Postgres works it out once
--    per query instead of once per row (Supabase advisor "auth_rls_initplan").
-- 2. my_attention (menu badges, run on every set page) checks visibility
--    itself instead of running each table's full access rules row by row.
--    Same counts: set member, department/group member, channel member who can
--    still view the channel.
-- 3. Drop a duplicate index on audit_log.

-- 1 ─────────────────────────────────────────────────────────────────────────
do $$
declare
  r record;
  v_using text;
  v_check text;
  v_sql text;
begin
  for r in
    select schemaname, tablename, policyname, qual, with_check
      from pg_policies
     where schemaname in ('public', 'storage')
       and coalesce(qual, '') || coalesce(with_check, '') ~ '(?<!SELECT )auth\.uid\(\)'
  loop
    v_using := regexp_replace(r.qual, '(?<!SELECT )auth\.uid\(\)', '(select auth.uid())', 'g');
    v_check := regexp_replace(r.with_check, '(?<!SELECT )auth\.uid\(\)', '(select auth.uid())', 'g');
    v_sql := format('alter policy %I on %I.%I', r.policyname, r.schemaname, r.tablename);
    if v_using is not null then v_sql := v_sql || format(' using (%s)', v_using); end if;
    if v_check is not null then v_sql := v_sql || format(' with check (%s)', v_check); end if;
    execute v_sql;
  end loop;
end $$;

-- 2 ─────────────────────────────────────────────────────────────────────────
create or replace function public.my_attention(p_set uuid)
returns jsonb
language plpgsql stable security definer
set search_path = public, app
as $$
declare
  v_uid uuid := auth.uid();
  v_me uuid;
  v_now timestamptz := now();
  v_out jsonb;
  v_platform jsonb := null;
begin
  if v_uid is null then return '{}'::jsonb; end if;
  select id into v_me from set_memberships
   where set_id = p_set and user_id = v_uid and status = 'active';
  if v_me is null then return '{}'::jsonb; end if;

  select jsonb_build_object(
    -- unread channels, not unread messages
    'chat', (select count(*) from channels c
               join channel_members cm on cm.channel_id = c.id and cm.membership_id = v_me
              where c.set_id = p_set and c.archived_at is null and not coalesce(cm.is_muted, false)
                and exists (select 1 from messages ms
                             where ms.channel_id = c.id and ms.deleted_at is null
                               and ms.author_id <> v_uid
                               and ms.created_at > coalesce(cm.last_read_at, cm.joined_at))
                and app.can_view_channel(c.id, v_uid)),
    'polls', (select count(*) from polls p
               where p.set_id = p_set and p.status = 'open'
                 and (p.opens_at is null or p.opens_at <= v_now)
                 and (p.closes_at is null or p.closes_at > v_now)
                 and (p.department_id is null or app.is_department_member(p.department_id, v_uid))
                 and not exists (select 1 from poll_votes v where v.poll_id = p.id and v.membership_id = v_me)),
    'quizzes', (select count(*) from quizzes q
                 where q.set_id = p_set and q.status = 'open'
                   and (q.opens_at is null or q.opens_at <= v_now)
                   and (q.closes_at is null or q.closes_at > v_now)
                   and (q.department_id is null or app.is_department_member(q.department_id, v_uid))
                   and not exists (select 1 from quiz_attempts a where a.quiz_id = q.id and a.membership_id = v_me and a.submitted_at is not null)),
    'elections', (select count(*) from elections e
                   where e.set_id = p_set and e.stage = 'voting'
                     and (e.voting_closes_at is null or e.voting_closes_at > v_now)
                     and (e.department_id is null or app.is_department_member(e.department_id, v_uid))
                     and not exists (select 1 from election_ballots b where b.election_id = e.id and b.membership_id = v_me)
                     and not exists (select 1 from election_votes ev where ev.election_id = e.id and ev.voter_membership_id = v_me)),
    'events', (select count(*) from events ev
                where ev.set_id = p_set and ev.requires_rsvp
                  and ev.status in ('open', 'scheduled', 'published')
                  and ev.starts_at > v_now
                  and (ev.rsvp_deadline is null or ev.rsvp_deadline > v_now)
                  and (ev.department_id is null or app.is_department_member(ev.department_id, v_uid))
                  and (ev.group_id is null or ev.visibility = 'public' or app.is_group_member(ev.group_id, v_uid))
                  and not exists (select 1 from event_rsvps r where r.event_id = ev.id and r.membership_id = v_me)),
    'birthdays', (select count(*) from public.set_birthdays(p_set, 0) b where b.is_today)
  ) into v_out;

  if app.is_platform_admin(v_uid) then
    v_platform := jsonb_build_object(
      'schools', (select count(*) from school_recommendations where status in ('pending', 'unverified')),
      'verify', (select count(distinct r.set_id) from set_verification_requests r
                   join sets s on s.id = r.set_id
                  where r.status = 'pending' and s.status <> 'verified' and s.archived_at is null),
      'reports', (select count(*) from set_reports where status = 'open'),
      'deletions', (select count(*) from set_deletion_requests where status = 'pending')
    );
  end if;

  return v_out || jsonb_build_object('platform', v_platform);
end $$;

revoke all on function public.my_attention(uuid) from public, anon;
grant execute on function public.my_attention(uuid) to authenticated;

-- 3 ─────────────────────────────────────────────────────────────────────────
drop index if exists public.audit_log_set_created_idx;
