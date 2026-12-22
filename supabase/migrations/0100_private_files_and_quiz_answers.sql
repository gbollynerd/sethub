-- 0100: quiz answers stay hidden until your last attempt, and private files are
-- only for the people who can see where they were posted.

CREATE OR REPLACE FUNCTION public.answer_quiz_question(p_quiz uuid, p_question uuid, p_answer_ids uuid[], p_text text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'app'
AS $function$
declare
  q quizzes; v_member uuid; v_attempt uuid; v_started timestamptz; qq quiz_questions;
  v_chosen uuid[]; v_correct uuid[]; v_ok boolean; v_existing quiz_responses;
begin
  select * into q from quizzes where id = p_quiz;
  if not found then raise exception 'quiz not found'; end if;
  if not q.show_answers then raise exception 'this quiz shows answers at the end'; end if;
  v_member := app.membership_id(q.set_id, auth.uid());
  if v_member is null then raise exception 'you are not an active member of this set'; end if;

  select id, started_at into v_attempt, v_started from quiz_attempts
   where quiz_id = p_quiz and membership_id = v_member and submitted_at is null
   order by started_at desc limit 1;
  if v_attempt is null then raise exception 'start the quiz first'; end if;
  -- With attempts left, showing the answer would hand over the next attempt.
  if (select count(*) from quiz_attempts where quiz_id = p_quiz and membership_id = v_member and submitted_at is not null) + 1
     < coalesce(q.attempts_allowed, 1) then
    raise exception 'answers are shown on your last attempt';
  end if;
  if q.time_limit_s is not null and now() > v_started + make_interval(secs => q.time_limit_s + 15) then
    raise exception 'time is up';
  end if;

  select * into qq from quiz_questions where id = p_question and quiz_id = p_quiz;
  if not found then raise exception 'question not found'; end if;

  select coalesce(array_agg(a.id), '{}') into v_correct
    from quiz_answers a where a.question_id = qq.id and a.is_correct;

  select * into v_existing from quiz_responses where attempt_id = v_attempt and question_id = qq.id;
  if found then
    return jsonb_build_object('locked', true, 'is_correct', v_existing.is_correct,
                              'chosen', to_jsonb(v_existing.answer_ids), 'correct_ids', to_jsonb(v_correct));
  end if;

  select coalesce(array_agg(x), '{}') into v_chosen
    from unnest(coalesce(p_answer_ids, '{}')) x
   where exists (select 1 from quiz_answers a where a.id = x and a.question_id = qq.id);

  if cardinality(v_correct) = 0 then v_ok := null;
  else v_ok := cardinality(v_chosen) > 0 and v_chosen @> v_correct and v_correct @> v_chosen;
  end if;

  insert into quiz_responses (attempt_id, question_id, answer_ids, text_answer, is_correct, points)
  values (v_attempt, qq.id, v_chosen, nullif(p_text, ''), v_ok, case when v_ok then qq.points else 0 end);

  return jsonb_build_object('locked', true, 'is_correct', v_ok,
                            'chosen', to_jsonb(v_chosen), 'correct_ids', to_jsonb(v_correct));
end $function$;

CREATE OR REPLACE FUNCTION public.submit_quiz_attempt(p_quiz uuid, p_responses jsonb, p_duration_s integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'app'
AS $function$
declare
  q quizzes; v_member uuid; v_used int; v_attempt uuid; v_started timestamptz; v_secs int;
  qq record; v_chosen uuid[]; v_correct uuid[]; v_ok boolean; v_score numeric := 0; v_max numeric := 0;
  v_resp jsonb; v_rank int; v_players int;
begin
  select * into q from quizzes where id = p_quiz for share;
  if not found then raise exception 'quiz not found'; end if;
  v_member := app.membership_id(q.set_id, auth.uid());
  if v_member is null then raise exception 'you are not an active member of this set'; end if;
  if q.department_id is not null and not app.is_department_member(q.department_id) then
    raise exception 'this quiz is for department members only';
  end if;
  if q.status <> 'open' then raise exception 'this quiz is not open'; end if;
  if q.opens_at is not null and q.opens_at > now() then raise exception 'this quiz has not opened yet'; end if;
  if q.closes_at is not null and q.closes_at <= now() - make_interval(secs => coalesce(q.time_limit_s, 0) + 30) then
    raise exception 'this quiz has closed';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('quiz-attempt:' || p_quiz::text || ':' || v_member::text, 0));

  select count(*) into v_used from quiz_attempts
   where quiz_id = p_quiz and membership_id = v_member and submitted_at is not null;
  if v_used >= q.attempts_allowed then
    raise exception 'you have used all % attempt(s) for this quiz', q.attempts_allowed;
  end if;

  select id, started_at into v_attempt, v_started from quiz_attempts
   where quiz_id = p_quiz and membership_id = v_member and submitted_at is null
   order by started_at desc limit 1 for update;
  if v_attempt is null then
    v_started := now() - make_interval(secs => greatest(coalesce(p_duration_s, 0), 0));
    insert into quiz_attempts (quiz_id, membership_id, started_at)
    values (p_quiz, v_member, v_started) returning id into v_attempt;
  end if;

  v_secs := greatest(0, extract(epoch from now() - v_started)::int);
  if q.time_limit_s is not null then v_secs := least(v_secs, q.time_limit_s); end if;

  for qq in select * from quiz_questions where quiz_id = p_quiz loop
    v_max := v_max + qq.points;
    if exists (select 1 from quiz_responses r where r.attempt_id = v_attempt and r.question_id = qq.id) then
      continue;
    end if;
    v_resp := null;
    select r into v_resp from jsonb_array_elements(coalesce(p_responses, '[]'::jsonb)) r
     where r->>'question_id' = qq.id::text limit 1;

    select coalesce(array_agg(x::uuid), '{}') into v_chosen
      from jsonb_array_elements_text(coalesce(v_resp->'answer_ids', '[]'::jsonb)) x
     where exists (select 1 from quiz_answers a where a.id = x::uuid and a.question_id = qq.id);

    select coalesce(array_agg(a.id), '{}') into v_correct
      from quiz_answers a where a.question_id = qq.id and a.is_correct;

    if cardinality(v_correct) = 0 then v_ok := null;
    else v_ok := cardinality(v_chosen) > 0 and v_chosen @> v_correct and v_correct @> v_chosen;
    end if;

    insert into quiz_responses (attempt_id, question_id, answer_ids, text_answer, is_correct, points)
    values (v_attempt, qq.id, v_chosen, nullif(v_resp->>'text_answer',''), v_ok,
            case when v_ok then qq.points else 0 end);
  end loop;

  select coalesce(sum(r.points), 0) into v_score from quiz_responses r where r.attempt_id = v_attempt;

  update quiz_attempts
     set score = v_score, max_score = v_max, duration_s = v_secs, submitted_at = now()
   where id = v_attempt;

  with best as (
    select distinct on (a.membership_id) a.membership_id, a.score, a.duration_s
      from quiz_attempts a where a.quiz_id = p_quiz and a.submitted_at is not null and a.voided_at is null
     order by a.membership_id, a.score desc, a.submitted_at asc
  ), ranked as (
    select membership_id, rank() over (order by score desc, duration_s asc nulls last) as rk from best
  )
  select (select rk from ranked where membership_id = v_member), (select count(*) from best)
    into v_rank, v_players;

  return jsonb_build_object('attempt_id', v_attempt, 'score', v_score, 'max_score', v_max,
                            'duration_s', v_secs, 'show_answers', q.show_answers and v_used + 1 >= coalesce(q.attempts_allowed, 1), 'pass_mark', q.pass_mark,
                            'rank', v_rank, 'players', v_players);
end $function$;

drop policy if exists quiz_answers_select on public.quiz_answers;
create policy quiz_answers_select on public.quiz_answers for select to authenticated using (
  exists (
    select 1 from quiz_questions qq join quizzes q on q.id = qq.quiz_id
     where qq.id = quiz_answers.question_id
       and (app.has_perm(q.set_id, 'quizzes.create', q.department_id)
            or (q.show_answers and app.is_set_member(q.set_id)
                and (q.department_id is null or app.is_department_member(q.department_id))
                and (q.status in ('closed', 'published')
                     or (q.closes_at is not null and q.closes_at <= now() - make_interval(secs => coalesce(q.time_limit_s, 0) + 30))
                     or (select count(*) from quiz_attempts a join set_memberships m on m.id = a.membership_id
                          where a.quiz_id = q.id and m.user_id = (select auth.uid()) and a.submitted_at is not null)
                        >= coalesce(q.attempts_allowed, 1))))));

-- Attempts on a department's quiz are for that department.
drop policy if exists quiz_attempts_select on public.quiz_attempts;
create policy quiz_attempts_select on public.quiz_attempts for select to authenticated using (
  exists (select 1 from quizzes q where q.id = quiz_attempts.quiz_id and app.is_set_member(q.set_id)
           and (q.department_id is null or app.is_department_member(q.department_id)
                or app.has_perm(q.set_id, 'quizzes.create', q.department_id))));

-- Private channels: only people added to them, the set owner included.
CREATE OR REPLACE FUNCTION app.can_view_channel(p_channel uuid, p_user uuid DEFAULT auth.uid())
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'app'
AS $function$
  select exists (
    select 1 from channels c
     where c.id = p_channel
       and app.is_set_member(c.set_id, p_user)
       and (c.department_id is null or app.is_department_member(c.department_id, p_user))
       and (c.visibility = 'public'
         or exists (select 1 from channel_members cm join set_memberships m on m.id = cm.membership_id
                     where cm.channel_id = c.id and m.user_id = p_user)));
$function$;

-- ...and nobody, admins included, can add themselves to one.
CREATE OR REPLACE FUNCTION app.guard_channel_member_impl(n channel_members, o channel_members, op text)
 RETURNS channel_members
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'app'
AS $function$
declare c channels;
begin
  select * into c from channels where id = n.channel_id;
  if not found then raise exception 'Channel not found.'; end if;
  if op = 'INSERT' and c.visibility = 'private' and c.group_id is null and c.department_id is null
     and c.created_by is distinct from auth.uid()
     and exists (select 1 from set_memberships m where m.id = n.membership_id and m.user_id = auth.uid()) then
    raise exception 'This channel is private. Ask someone in it to add you.';
  end if;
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
end $function$;

-- Albums made for a committee or group are for its members.
drop policy if exists albums_select on public.albums;
create policy albums_select on public.albums for select to authenticated using (
  (app.is_set_member(set_id)
   and (department_id is null or app.is_department_member(department_id))
   and (group_id is null or app.is_group_member(group_id)))
  or app.has_perm(set_id, 'albums.manage', department_id)
  or created_by = (select auth.uid()));

/* ── Stored files ─────────────────────────────────────────────────────────── */

create or replace function app.path_uuid(p_name text, p_part int) returns uuid
language plpgsql immutable set search_path to 'public', 'app' as $$
begin
  return (string_to_array(p_name, '/'))[p_part]::uuid;
exception when others then return null;
end $$;

create index if not exists documents_storage_path_idx on public.documents (storage_path);
create index if not exists financial_statements_storage_path_idx on public.financial_statements (storage_path);

-- Reading a file needs the same access as the channel, album or document it
-- belongs to. (Sub-selects on documents and albums run under their own rules.)
drop policy if exists "set members read" on storage.objects;
create policy "set members read" on storage.objects for select to authenticated using (
  bucket_id in ('albums', 'messages', 'documents', 'projects')
  and app.path_set_id(name) is not null
  and app.is_set_member(app.path_set_id(name))
  and case bucket_id
        when 'messages' then app.can_view_channel(app.path_uuid(name, 2))
        when 'albums' then exists (select 1 from public.albums a where a.id = app.path_uuid(objects.name, 2))
        when 'documents' then owner = (select auth.uid())
          or exists (select 1 from public.documents d where d.storage_path = objects.name)
          or exists (select 1 from public.financial_statements f where f.storage_path = objects.name)
        else true
      end);

drop policy if exists "set members write" on storage.objects;
create policy "set members write" on storage.objects for insert to authenticated with check (
  bucket_id in ('albums', 'messages', 'documents', 'projects')
  and app.path_set_id(name) is not null
  and app.is_set_member(app.path_set_id(name))
  and case bucket_id
        when 'messages' then app.can_post_in_channel(app.path_uuid(name, 2))
        when 'albums' then exists (select 1 from public.albums a where a.id = app.path_uuid(objects.name, 2))
        else true
      end);

-- Profile photos and logos still open by their address, but nobody can list them.
drop policy if exists "public read avatars" on storage.objects;
drop policy if exists "own public files read" on storage.objects;
create policy "own public files read" on storage.objects for select to authenticated using (
  bucket_id in ('avatars', 'branding')
  and (owner = (select auth.uid()) or (storage.foldername(name))[1] = (select auth.uid())::text));

/* ── Class names ──────────────────────────────────────────────────────────── */

-- Adding a class to the list tidies up what members already typed, so
-- "SS3 GREEN" and "SS3 Green " become the listed spelling.
create or replace function app.on_class_added() returns trigger
language plpgsql security definer set search_path to 'public', 'app' as $$
begin
  update set_memberships m set class_arm = new.name
    from sets s
   where s.id = m.set_id and s.institution_id = new.institution_id
     and lower(btrim(m.class_arm)) = lower(btrim(new.name)) and m.class_arm <> new.name;
  return null;
end $$;
revoke execute on function app.on_class_added() from public, anon, authenticated;
drop trigger if exists trg_class_added on public.institution_classes;
create trigger trg_class_added after insert on public.institution_classes for each row execute function app.on_class_added();

/* ── Reporting members ────────────────────────────────────────────────────── */

-- The form offered reasons and targets these checks refused, so reports about
-- greeting cards, or marked "inappropriate" or "privacy", never saved.
alter table public.reports drop constraint if exists reports_reason_check;
alter table public.reports add constraint reports_reason_check check (reason in
  ('spam', 'harassment', 'hate', 'impersonation', 'nudity', 'misinformation', 'financial', 'other',
   'privacy', 'inappropriate', 'not_member'));
alter table public.reports drop constraint if exists reports_target_type_check;
alter table public.reports add constraint reports_target_type_check check (target_type in
  ('member', 'message', 'announcement', 'album_media', 'document', 'business', 'channel', 'comment', 'greeting_card', 'profile'));

-- What was reported, as it stood: messages in private channels can't be opened by
-- moderators who aren't in them, and anything can be deleted later.
alter table public.reports add column if not exists snapshot jsonb;
-- One open report per person per thing.
create unique index if not exists reports_one_open_each on public.reports (reporter_id, target_type, target_id)
  where status in ('open', 'reviewing');

-- Is this report about the given person's own membership?
create or replace function app.report_is_about(p_target_type text, p_target uuid, p_snapshot jsonb, p_user uuid) returns boolean
language sql stable security definer set search_path to 'public', 'app' as $$
  select exists (select 1 from set_memberships m where m.user_id = p_user
                  and m.id = case when p_target_type = 'member' then p_target else nullif(p_snapshot->>'membership_id', '')::uuid end);
$$;
revoke execute on function app.report_is_about(text, uuid, jsonb, uuid) from public, anon;
grant execute on function app.report_is_about(text, uuid, jsonb, uuid) to authenticated;

create or replace function app.on_report_insert() returns trigger
language plpgsql security definer set search_path to 'public', 'app' as $$
declare v_member uuid; v_name text; v_text text; v_where text;
begin
  new.status := 'open'; new.handled_by := null; new.handled_at := null; new.resolution := null; new.snapshot := null;
  new.details := left(nullif(btrim(new.details), ''), 2000);
  if new.target_type = 'member' then
    select m.id into v_member from set_memberships m where m.id = new.target_id and m.set_id = new.set_id;
    if v_member is null then raise exception 'That member isn''t in this set.'; end if;
  elsif new.target_type = 'message' then
    select ms.membership_id, ms.body, '#' || c.name into v_member, v_text, v_where
      from messages ms join channels c on c.id = ms.channel_id
     where ms.id = new.target_id and c.set_id = new.set_id and app.can_view_channel(c.id, new.reporter_id);
    if not found then raise exception 'That message isn''t available.'; end if;
  elsif new.target_type = 'greeting_card' then
    select g.sender_membership_id, g.message into v_member, v_text
      from greeting_cards g join set_memberships m on m.id = g.sender_membership_id
     where g.id = new.target_id and m.set_id = new.set_id;
  end if;
  if exists (select 1 from set_memberships m where m.id = v_member and m.user_id = new.reporter_id) then
    raise exception 'You can''t report yourself.';
  end if;
  select p.display_name into v_name from set_memberships m join profiles p on p.id = m.user_id where m.id = v_member;
  new.snapshot := jsonb_build_object('membership_id', v_member, 'name', v_name, 'text', left(v_text, 2000), 'where', v_where);
  return new;
end $$;
revoke execute on function app.on_report_insert() from public, anon, authenticated;
drop trigger if exists trg_report_insert on public.reports;
create trigger trg_report_insert before insert on public.reports for each row execute function app.on_report_insert();

-- Tell the set's moderators, but never the person reported, and never who sent it.
create or replace function app.on_report_notify() returns trigger
language plpgsql security definer set search_path to 'public', 'app' as $$
declare r record;
begin
  for r in
    select m.user_id from set_memberships m
     where m.set_id = new.set_id and m.status = 'active' and m.user_id <> new.reporter_id
       and m.id is distinct from nullif(new.snapshot->>'membership_id', '')::uuid
       and (app.is_set_owner(new.set_id, m.user_id) or app.has_perm(new.set_id, 'moderation.reports', new.department_id, m.user_id))
  loop
    perform app.notify_user(r.user_id, new.set_id, new.department_id, 'moderation.report',
      case when new.target_type = 'member' then 'A member was reported' else 'Something was reported' end,
      'Open Moderation to review it.', '/s/' || new.set_id::text || '/admin/moderation',
      'shield', 'high', null, 'reports', new.id, 'admin_actions');
  end loop;
  return null;
exception when others then
  raise warning 'on_report_notify: %', sqlerrm;
  return null;
end $$;
revoke execute on function app.on_report_notify() from public, anon, authenticated;
drop trigger if exists trg_report_notify on public.reports;
create trigger trg_report_notify after insert on public.reports for each row execute function app.on_report_notify();

drop policy if exists reports_insert on public.reports;
create policy reports_insert on public.reports for insert to authenticated with check (
  reporter_id = (select auth.uid()) and set_id is not null and app.is_set_member(set_id));
-- Moderators can't see or settle reports about themselves.
drop policy if exists reports_select on public.reports;
create policy reports_select on public.reports for select to authenticated using (
  reporter_id = (select auth.uid())
  or (app.has_perm(set_id, 'moderation.reports', department_id)
      and not app.report_is_about(target_type, target_id, snapshot, (select auth.uid()))));
drop policy if exists reports_update on public.reports;
create policy reports_update on public.reports for update to authenticated using (
  app.has_perm(set_id, 'moderation.reports', department_id)
  and not app.report_is_about(target_type, target_id, snapshot, (select auth.uid())))
  with check (app.has_perm(set_id, 'moderation.reports', department_id));
