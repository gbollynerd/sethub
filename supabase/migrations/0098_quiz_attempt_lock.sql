-- 0098: one member can't get more attempts than a quiz allows by submitting
-- or starting twice at the same time (double tap, two tabs, slow network retry).
--
-- Before: start_quiz_attempt and submit_quiz_attempt counted the member's
-- finished attempts *before* taking any lock. Two submits arriving together
-- both saw "0 used"; the second then found no open attempt (the first had just
-- finished it) and created and scored a brand-new one, so a one-attempt quiz
-- ended up with two scored attempts. Two simultaneous starts could likewise
-- open two attempts.
--
-- Fix: take a transaction-level advisory lock per (quiz, member) before
-- counting, so these calls run one after the other for the same person.
-- Different members never wait on each other.

create or replace function public.start_quiz_attempt(p_quiz uuid)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'app'
as $function$
declare
  q quizzes; v_member uuid; v_used int; v_attempt quiz_attempts; v_play jsonb;
begin
  select * into q from quizzes where id = p_quiz;
  if not found then raise exception 'quiz not found'; end if;
  v_member := app.membership_id(q.set_id);
  if v_member is null then raise exception 'you are not an active member of this set'; end if;

  perform pg_advisory_xact_lock(hashtextextended('quiz-attempt:' || p_quiz::text || ':' || v_member::text, 0));

  v_play := public.get_quiz_play(p_quiz);
  if not (v_play->>'is_open')::boolean then
    return v_play || jsonb_build_object('attempt_id', null, 'started_at', null, 'server_now', now());
  end if;

  select count(*) into v_used from quiz_attempts
   where quiz_id = p_quiz and membership_id = v_member and submitted_at is not null;
  if v_used >= q.attempts_allowed then
    return v_play || jsonb_build_object('attempt_id', null, 'started_at', null, 'server_now', now());
  end if;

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
end $function$;

create or replace function public.submit_quiz_attempt(p_quiz uuid, p_responses jsonb, p_duration_s integer default null::integer)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'app'
as $function$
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

  -- Serialise this member's submits and starts for this quiz before counting.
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
      from quiz_attempts a where a.quiz_id = p_quiz and a.submitted_at is not null
     order by a.membership_id, a.score desc, a.duration_s asc nulls last
  ), ranked as (
    select membership_id, rank() over (order by score desc, duration_s asc nulls last) as rk from best
  )
  select (select rk from ranked where membership_id = v_member), (select count(*) from best)
    into v_rank, v_players;

  return jsonb_build_object('attempt_id', v_attempt, 'score', v_score, 'max_score', v_max,
                            'duration_s', v_secs, 'show_answers', q.show_answers, 'pass_mark', q.pass_mark,
                            'rank', v_rank, 'players', v_players);
end $function$;

-- Quiz edits weren't in the audit log, so there was no record of when a quiz's
-- attempts, timer or closing time changed. Log those edits from now on.
create or replace function app.audit_quiz_settings()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public', 'app'
as $function$
declare v_changed text[] := '{}';
begin
  if new.attempts_allowed is distinct from old.attempts_allowed then v_changed := v_changed || ('attempts ' || coalesce(old.attempts_allowed::text,'–') || ' → ' || coalesce(new.attempts_allowed::text,'–')); end if;
  if new.time_limit_s is distinct from old.time_limit_s then v_changed := v_changed || 'time limit'::text; end if;
  if new.opens_at is distinct from old.opens_at then v_changed := v_changed || 'opening time'::text; end if;
  if new.closes_at is distinct from old.closes_at then v_changed := v_changed || 'closing time'::text; end if;
  if new.prize is distinct from old.prize then v_changed := v_changed || 'prize'::text; end if;
  if new.status is distinct from old.status then v_changed := v_changed || ('status ' || old.status::text || ' → ' || new.status::text); end if;
  if cardinality(v_changed) > 0 then
    perform app.audit_write(new.set_id, 'content.quiz_updated', 'quiz', new.id, new.title,
      'Quiz settings changed: ' || array_to_string(v_changed, ', '), new.department_id);
  end if;
  return new;
end $function$;

drop trigger if exists trg_audit_quiz_settings on public.quizzes;
create trigger trg_audit_quiz_settings after update on public.quizzes
  for each row execute function app.audit_quiz_settings();
