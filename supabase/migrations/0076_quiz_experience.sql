-- 0076: the quiz experience — standings, per-quiz overview, instant answer
-- feedback, host preview, question stats, and your rank when you hand in.

-- Is the caller a quiz host in this set?
create or replace function app.can_host_quizzes(p_set uuid)
returns boolean
language sql stable security definer
set search_path = public, app
as $$
  select exists (select 1 from sets s where s.id = p_set and s.owner_id = auth.uid())
      or coalesce(app.has_perm(p_set, 'quizzes.create', null, auth.uid()), false);
$$;

-- Overall standings: each member's best attempt per quiz, added up.
-- p_since limits to attempts handed in since then (e.g. start of the month).
create or replace function public.quiz_standings(p_set uuid, p_since timestamptz default null)
returns table (membership_id uuid, name text, avatar_url text, points numeric, max_points numeric,
               quizzes_played int, avg_secs int, rank int)
language sql stable security definer
set search_path = public, app
as $$
  with best as (
    select distinct on (a.membership_id, a.quiz_id)
           a.membership_id, a.quiz_id, a.score, a.max_score, a.duration_s
      from quiz_attempts a
      join quizzes q on q.id = a.quiz_id
     where q.set_id = p_set and a.submitted_at is not null
       and (p_since is null or a.submitted_at >= p_since)
       and app.is_set_member(p_set, auth.uid())
     order by a.membership_id, a.quiz_id, a.score desc, a.duration_s asc nulls last
  ), agg as (
    select b.membership_id, sum(b.score) as points, sum(b.max_score) as max_points,
           count(*)::int as quizzes_played, round(avg(b.duration_s))::int as avg_secs
      from best b group by b.membership_id
  )
  select g.membership_id, coalesce(p.display_name, 'Member'), p.avatar_url,
         g.points, g.max_points, g.quizzes_played, g.avg_secs,
         (rank() over (order by g.points desc, g.avg_secs asc nulls last))::int
    from agg g
    join set_memberships m on m.id = g.membership_id and m.status = 'active'
    join profiles p on p.id = m.user_id
   order by 8, 2
   limit 100;
$$;

-- One row per quiz in the set: how many have played, and how you did.
create or replace function public.quiz_overview(p_set uuid)
returns table (quiz_id uuid, players int, my_best numeric, my_max numeric, my_attempts int)
language sql stable security definer
set search_path = public, app
as $$
  select q.id,
         (select count(distinct a.membership_id)::int from quiz_attempts a
           where a.quiz_id = q.id and a.submitted_at is not null),
         (select max(a.score) from quiz_attempts a
           where a.quiz_id = q.id and a.submitted_at is not null and a.membership_id = app.membership_id(p_set, auth.uid())),
         (select max(a.max_score) from quiz_attempts a
           where a.quiz_id = q.id and a.submitted_at is not null and a.membership_id = app.membership_id(p_set, auth.uid())),
         (select count(*)::int from quiz_attempts a
           where a.quiz_id = q.id and a.submitted_at is not null and a.membership_id = app.membership_id(p_set, auth.uid()))
    from quizzes q
   where q.set_id = p_set and app.is_set_member(p_set, auth.uid());
$$;

-- Lock in one answer during a "show answers" quiz and say straight away
-- whether it was right. A locked answer can't be changed afterwards.
create or replace function public.answer_quiz_question(p_quiz uuid, p_question uuid, p_answer_ids uuid[], p_text text default null)
returns jsonb
language plpgsql security definer
set search_path = public, app
as $$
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
end $$;

-- Hand in. Answers already locked in stay as they were; the rest are graded now.
create or replace function public.submit_quiz_attempt(p_quiz uuid, p_responses jsonb, p_duration_s integer default null)
returns jsonb
language plpgsql security definer
set search_path = public, app
as $$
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
      continue; -- locked in during play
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

  -- Where you stand on this quiz (best attempt per member, score then time).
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
end $$;

-- Hosts: play any quiz (drafts too) as a test. Includes the answer key;
-- nothing is saved.
create or replace function public.preview_quiz(p_quiz uuid)
returns jsonb
language plpgsql stable security definer
set search_path = public, app
as $$
declare q quizzes;
begin
  select * into q from quizzes where id = p_quiz;
  if not found then raise exception 'quiz not found'; end if;
  if not app.can_host_quizzes(q.set_id) then raise exception 'only quiz hosts can test a quiz'; end if;
  return jsonb_build_object(
    'time_limit_s', q.time_limit_s,
    'question_time_s', q.question_time_s,
    'show_answers', q.show_answers,
    'pass_mark', q.pass_mark,
    'questions', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', qq.id, 'prompt', qq.prompt, 'kind', qq.kind, 'points', qq.points, 'image_url', qq.image_url,
               'answers', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'label', a.label, 'is_correct', a.is_correct)
                                                    order by a.sort_order)
                                     from quiz_answers a where a.question_id = qq.id), '[]'::jsonb))
             order by qq.sort_order)
        from quiz_questions qq where qq.quiz_id = p_quiz), '[]'::jsonb));
end $$;

-- Hosts: how players did on each question (handed-in attempts only).
create or replace function public.quiz_question_stats(p_quiz uuid)
returns jsonb
language plpgsql stable security definer
set search_path = public, app
as $$
declare q quizzes;
begin
  select * into q from quizzes where id = p_quiz;
  if not found then raise exception 'quiz not found'; end if;
  if not app.can_host_quizzes(q.set_id) then raise exception 'only quiz hosts can see question stats'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', qq.id, 'prompt', qq.prompt, 'position', qq.sort_order,
             'answered', (select count(*) from quiz_responses r join quiz_attempts a on a.id = r.attempt_id
                           where r.question_id = qq.id and a.submitted_at is not null),
             'correct', (select count(*) from quiz_responses r join quiz_attempts a on a.id = r.attempt_id
                          where r.question_id = qq.id and a.submitted_at is not null and r.is_correct),
             'answers', coalesce((select jsonb_agg(jsonb_build_object(
                          'id', an.id, 'label', an.label, 'is_correct', an.is_correct,
                          'picks', (select count(*) from quiz_responses r join quiz_attempts a on a.id = r.attempt_id
                                     where r.question_id = qq.id and a.submitted_at is not null and an.id = any(r.answer_ids)))
                          order by an.sort_order)
                        from quiz_answers an where an.question_id = qq.id), '[]'::jsonb))
           order by qq.sort_order)
      from quiz_questions qq where qq.quiz_id = p_quiz), '[]'::jsonb);
end $$;

grant execute on function public.quiz_standings(uuid, timestamptz) to authenticated;
grant execute on function public.quiz_overview(uuid) to authenticated;
grant execute on function public.answer_quiz_question(uuid, uuid, uuid[], text) to authenticated;
grant execute on function public.preview_quiz(uuid) to authenticated;
grant execute on function public.quiz_question_stats(uuid) to authenticated;
revoke execute on function app.can_host_quizzes(uuid) from public, anon;
grant execute on function app.can_host_quizzes(uuid) to authenticated;
