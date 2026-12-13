-- 0075: quiz timers enforced by the server.
--
-- Starting a quiz now opens an attempt row (started_at = server time).
-- Reloading the page or opening it on another device resumes that attempt
-- with the clock still running, instead of starting a fresh one. Submitting
-- grades that open attempt, and the time taken is measured by the server.

create or replace function public.start_quiz_attempt(p_quiz uuid)
returns jsonb
language plpgsql security definer
set search_path = public, app
as $$
declare
  q quizzes; v_member uuid; v_used int; v_attempt quiz_attempts; v_play jsonb;
begin
  select * into q from quizzes where id = p_quiz;
  if not found then raise exception 'quiz not found'; end if;
  v_member := app.membership_id(q.set_id);
  if v_member is null then raise exception 'you are not an active member of this set'; end if;

  v_play := public.get_quiz_play(p_quiz);
  if not (v_play->>'is_open')::boolean then
    return v_play || jsonb_build_object('attempt_id', null, 'started_at', null, 'server_now', now());
  end if;

  select count(*) into v_used from quiz_attempts
   where quiz_id = p_quiz and membership_id = v_member and submitted_at is not null;
  if v_used >= q.attempts_allowed then
    return v_play || jsonb_build_object('attempt_id', null, 'started_at', null, 'server_now', now());
  end if;

  -- Resume the attempt already running, if any.
  select * into v_attempt from quiz_attempts
   where quiz_id = p_quiz and membership_id = v_member and submitted_at is null
   order by started_at desc limit 1;
  if not found then
    insert into quiz_attempts (quiz_id, membership_id, started_at)
    values (p_quiz, v_member, now())
    returning * into v_attempt;
  end if;

  return v_play || jsonb_build_object(
    'attempt_id', v_attempt.id,
    'started_at', v_attempt.started_at,
    'server_now', now());
end $$;

grant execute on function public.start_quiz_attempt(uuid) to authenticated;

create or replace function public.submit_quiz_attempt(p_quiz uuid, p_responses jsonb, p_duration_s integer default null)
returns jsonb
language plpgsql security definer
set search_path = public, app
as $$
declare
  q quizzes; v_member uuid; v_used int; v_attempt uuid; v_started timestamptz; v_secs int;
  qq record; v_chosen uuid[]; v_correct uuid[]; v_ok boolean; v_score numeric := 0; v_max numeric := 0;
  v_resp jsonb;
begin
  select * into q from quizzes where id = p_quiz for share;
  if not found then raise exception 'quiz not found'; end if;
  v_member := app.membership_id(q.set_id);
  if v_member is null then raise exception 'you are not an active member of this set'; end if;
  if q.department_id is not null and not app.is_department_member(q.department_id) then
    raise exception 'this quiz is for department members only';
  end if;
  if q.status <> 'open' then raise exception 'this quiz is not open'; end if;
  if q.opens_at is not null and q.opens_at > now() then raise exception 'this quiz has not opened yet'; end if;
  -- A timed attempt that was running when the quiz closed may still hand in.
  if q.closes_at is not null and q.closes_at <= now() - make_interval(secs => coalesce(q.time_limit_s, 0) + 30) then
    raise exception 'this quiz has closed';
  end if;

  select count(*) into v_used from quiz_attempts
   where quiz_id = p_quiz and membership_id = v_member and submitted_at is not null;
  if v_used >= q.attempts_allowed then
    raise exception 'you have used all % attempt(s) for this quiz', q.attempts_allowed;
  end if;

  -- The attempt opened by start_quiz_attempt; older clients without one get a new row.
  select id, started_at into v_attempt, v_started from quiz_attempts
   where quiz_id = p_quiz and membership_id = v_member and submitted_at is null
   order by started_at desc limit 1 for update;
  if v_attempt is null then
    v_started := now() - make_interval(secs => greatest(coalesce(p_duration_s, 0), 0));
    insert into quiz_attempts (quiz_id, membership_id, started_at)
    values (p_quiz, v_member, v_started) returning id into v_attempt;
  end if;

  v_secs := greatest(0, extract(epoch from now() - v_started)::int);
  -- Never record more than the time allowed (the app submits automatically at zero).
  if q.time_limit_s is not null then v_secs := least(v_secs, q.time_limit_s); end if;

  for qq in select * from quiz_questions where quiz_id = p_quiz loop
    v_max := v_max + qq.points;
    v_resp := null;
    select r into v_resp from jsonb_array_elements(coalesce(p_responses, '[]'::jsonb)) r
     where r->>'question_id' = qq.id::text limit 1;

    select coalesce(array_agg(x::uuid), '{}') into v_chosen
      from jsonb_array_elements_text(coalesce(v_resp->'answer_ids', '[]'::jsonb)) x
     where exists (select 1 from quiz_answers a where a.id = x::uuid and a.question_id = qq.id);

    select coalesce(array_agg(a.id), '{}') into v_correct
      from quiz_answers a where a.question_id = qq.id and a.is_correct;

    if cardinality(v_correct) = 0 then
      v_ok := null;
    else
      v_ok := cardinality(v_chosen) > 0 and v_chosen @> v_correct and v_correct @> v_chosen;
    end if;
    if v_ok then v_score := v_score + qq.points; end if;

    insert into quiz_responses (attempt_id, question_id, answer_ids, text_answer, is_correct, points)
    values (v_attempt, qq.id, v_chosen, nullif(v_resp->>'text_answer',''), v_ok,
            case when v_ok then qq.points else 0 end);
  end loop;

  update quiz_attempts
     set score = v_score, max_score = v_max, duration_s = v_secs, submitted_at = now()
   where id = v_attempt;

  return jsonb_build_object('attempt_id', v_attempt, 'score', v_score, 'max_score', v_max,
                            'duration_s', v_secs, 'show_answers', q.show_answers, 'pass_mark', q.pass_mark);
end $$;

-- The Quizzes badge clears once you hand in, not when you open a quiz.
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
                   and not exists (select 1 from quiz_attempts a where a.quiz_id = q.id and a.membership_id = v_me and a.submitted_at is not null)),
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

