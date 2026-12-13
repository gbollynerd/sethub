-- 0074: "needs your attention" — platform-admin notifications and menu badges.
--
-- 1. Every SetHub admin (platform_admins) gets a notification when something
--    lands in a /platform queue: a school suggestion, a verification request,
--    a report or claim, or a set deletion request.
-- 2. my_attention(set) returns the counts behind the menu badges for one set,
--    worked out as the signed-in member (RLS decides what they can see).

create or replace function app.notify_platform_admins(
  p_kind text, p_title text, p_body text, p_href text,
  p_priority text, p_actor uuid, p_source_type text, p_source_id uuid
) returns void
language plpgsql security definer
set search_path = public, app, extensions
as $$
declare r record;
begin
  for r in select user_id from platform_admins loop
    perform app.notify_user(r.user_id, null, null, p_kind, p_title, p_body, p_href,
      'shield', p_priority, p_actor, p_source_type, p_source_id, null);
  end loop;
end $$;

create or replace function app.trg_platform_attention()
returns trigger
language plpgsql security definer
set search_path = public, app, extensions
as $$
declare v_set text;
begin
  if tg_table_name = 'school_recommendations' then
    if new.status not in ('pending', 'unverified') then return new; end if;
    perform app.notify_platform_admins('platform.school_suggestion',
      'New school suggestion: ' || new.name,
      coalesce(nullif(concat_ws(', ', new.city, new.state, new.country), ''), 'Add it to the directory or reject it.'),
      '/platform?show=schools', 'normal', new.submitted_by, 'school_recommendations', new.id);

  elsif tg_table_name = 'set_verification_requests' then
    if new.status <> 'pending' then return new; end if;
    select s.name || ' · ' || coalesce(i.short_name, i.name) into v_set
      from sets s join institutions i on i.id = s.institution_id where s.id = new.set_id;
    perform app.notify_platform_admins('platform.verification_request',
      'Verification request: ' || coalesce(v_set, 'a set'),
      coalesce('Requested by the ' || new.role_in_set, 'A set is asking to be verified.'),
      '/platform?show=verify', 'high', new.submitted_by, 'set_verification_requests', new.id);

  elsif tg_table_name = 'set_reports' then
    if new.status <> 'open' then return new; end if;
    select s.name || ' · ' || coalesce(i.short_name, i.name) into v_set
      from sets s join institutions i on i.id = s.institution_id where s.id = new.set_id;
    perform app.notify_platform_admins('platform.report',
      'New report on ' || coalesce(v_set, 'a set'),
      coalesce(replace(new.kind::text, '_', ' '), 'A member reported a problem.'),
      '/platform?show=reports', 'urgent', new.reporter_id, 'set_reports', new.id);

  elsif tg_table_name = 'set_deletion_requests' then
    if new.status <> 'pending' then return new; end if;
    perform app.notify_platform_admins('platform.deletion_request',
      'Deletion request: ' || coalesce(new.set_name, 'a set') || coalesce(' · ' || new.institution_name, ''),
      coalesce(new.member_count::text || ' members. ', '') || coalesce(new.reason, ''),
      '/platform?show=deletions', 'high', new.requested_by, 'set_deletion_requests', new.id);
  end if;
  return new;
end $$;

drop trigger if exists platform_attention on school_recommendations;
create trigger platform_attention after insert on school_recommendations
  for each row execute function app.trg_platform_attention();
drop trigger if exists platform_attention on set_verification_requests;
create trigger platform_attention after insert on set_verification_requests
  for each row execute function app.trg_platform_attention();
drop trigger if exists platform_attention on set_reports;
create trigger platform_attention after insert on set_reports
  for each row execute function app.trg_platform_attention();
drop trigger if exists platform_attention on set_deletion_requests;
create trigger platform_attention after insert on set_deletion_requests
  for each row execute function app.trg_platform_attention();

-- Counts behind the menu badges. Runs as the caller so it only counts what
-- they can see (polls for their department, events they're invited to, …).
create or replace function public.my_attention(p_set uuid)
returns jsonb
language plpgsql stable security invoker
set search_path = public, app
as $$
declare
  v_me uuid;
  v_now timestamptz := now();
  v_out jsonb;
  v_platform jsonb := null;
begin
  select id into v_me from set_memberships
   where set_id = p_set and user_id = auth.uid() and status = 'active';
  if v_me is null then return '{}'::jsonb; end if;

  select jsonb_build_object(
    -- unread channels, not unread messages
    'chat', (select count(*) from channels c
               join channel_members cm on cm.channel_id = c.id and cm.membership_id = v_me
              where c.set_id = p_set and c.archived_at is null and not coalesce(cm.is_muted, false)
                and exists (select 1 from messages ms
                             where ms.channel_id = c.id and ms.deleted_at is null
                               and ms.author_id <> auth.uid()
                               and ms.created_at > coalesce(cm.last_read_at, cm.joined_at))),
    'polls', (select count(*) from polls p
               where p.set_id = p_set and p.status = 'open'
                 and (p.opens_at is null or p.opens_at <= v_now)
                 and (p.closes_at is null or p.closes_at > v_now)
                 and not exists (select 1 from poll_votes v where v.poll_id = p.id and v.membership_id = v_me)),
    'quizzes', (select count(*) from quizzes q
                 where q.set_id = p_set and q.status = 'open'
                   and (q.opens_at is null or q.opens_at <= v_now)
                   and (q.closes_at is null or q.closes_at > v_now)
                   and not exists (select 1 from quiz_attempts a where a.quiz_id = q.id and a.membership_id = v_me)),
    'elections', (select count(*) from elections e
                   where e.set_id = p_set and e.stage = 'voting'
                     and (e.voting_closes_at is null or e.voting_closes_at > v_now)
                     and not exists (select 1 from election_ballots b where b.election_id = e.id and b.membership_id = v_me)
                     and not exists (select 1 from election_votes ev where ev.election_id = e.id and ev.voter_membership_id = v_me)),
    'events', (select count(*) from events ev
                where ev.set_id = p_set and ev.requires_rsvp
                  and ev.status in ('open', 'scheduled', 'published')
                  and ev.starts_at > v_now
                  and (ev.rsvp_deadline is null or ev.rsvp_deadline > v_now)
                  and not exists (select 1 from event_rsvps r where r.event_id = ev.id and r.membership_id = v_me)),
    'birthdays', (select count(*) from public.set_birthdays(p_set, 0) b where b.is_today)
  ) into v_out;

  if app.is_platform_admin(auth.uid()) then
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

grant execute on function public.my_attention(uuid) to authenticated;
revoke execute on function app.notify_platform_admins(text, text, text, text, text, uuid, text, uuid) from public, anon, authenticated;
