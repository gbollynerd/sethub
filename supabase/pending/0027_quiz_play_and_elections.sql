-- ============================================================================
-- SetHub — 0027 QUIZ PLAY + ELECTION LIFECYCLE (Dec 2026 review)
--
-- Quizzes: members could not take a quiz at all, every member could read the
-- answer key (quiz_answers.is_correct), and quiz_attempts let any member
-- delete or rewrite anyone's attempt. Attempts are now graded server-side by
-- submit_quiz_attempt(); the answer key is only readable by quiz managers, or
-- by a member after they have submitted (when show_answers is on) or once the
-- quiz is closed.
--
-- Elections: there was no way to leave 'draft', add candidates or nominate,
-- and cast_election_ballot() accepted any candidate id. This adds
-- set_election_stage(), nominate_candidate(), review_candidate(), and
-- validates every ballot choice.
-- ============================================================================

-- ------------------------------------------------------------- QUIZZES --
drop policy if exists quiz_answers_select on quiz_answers;
do $$ declare r record; begin
  for r in select policyname from pg_policies where tablename = 'quiz_answers' and cmd = 'SELECT' loop
    execute format('drop policy %I on quiz_answers', r.policyname);
  end loop;
end $$;

create policy quiz_answers_select on quiz_answers for select using (
  exists (
    select 1 from quiz_questions qq join quizzes q on q.id = qq.quiz_id
     where qq.id = quiz_answers.question_id
       and app.is_set_member(q.set_id)
       and (
         app.has_perm(q.set_id, 'quizzes.create', q.department_id)
         or (q.show_answers and q.status in ('closed','published'))
         or (q.show_answers and exists (
               select 1 from quiz_attempts a join set_memberships m on m.id = a.membership_id
                where a.quiz_id = q.id and m.user_id = auth.uid() and a.submitted_at is not null))
       )));

-- Attempts and responses are written only by submit_quiz_attempt().
do $$ declare r record; begin
  for r in select tablename, policyname from pg_policies
            where tablename in ('quiz_attempts','quiz_responses') loop
    execute format('drop policy %I on %I', r.policyname, r.tablename);
  end loop;
end $$;

create policy quiz_attempts_select on quiz_attempts for select using (
  exists (select 1 from quizzes q where q.id = quiz_attempts.quiz_id and app.is_set_member(q.set_id)));
create policy quiz_attempts_manage on quiz_attempts for delete using (
  exists (select 1 from quizzes q where q.id = quiz_attempts.quiz_id
           and app.has_perm(q.set_id, 'quizzes.create', q.department_id)));

create policy quiz_responses_select on quiz_responses for select using (
  exists (select 1 from quiz_attempts a
            join set_memberships m on m.id = a.membership_id
            join quizzes q on q.id = a.quiz_id
           where a.id = quiz_responses.attempt_id
             and (m.user_id = auth.uid() or app.has_perm(q.set_id, 'quizzes.create', q.department_id))));

-- Questions + answer labels for someone about to play — never is_correct.
create or replace function get_quiz_play(p_quiz uuid)
returns jsonb language plpgsql volatile security definer set search_path = public, app as $$
declare q quizzes; v_member uuid; v_used int; v_questions jsonb;
begin
  select * into q from quizzes where id = p_quiz;
  if not found then raise exception 'quiz not found'; end if;
  v_member := app.membership_id(q.set_id);
  if v_member is null then raise exception 'you are not an active member of this set'; end if;
  if q.department_id is not null and not app.is_department_member(q.department_id) then
    raise exception 'this quiz is for department members only';
  end if;

  select count(*) into v_used from quiz_attempts
   where quiz_id = p_quiz and membership_id = v_member and submitted_at is not null;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', qq.id, 'prompt', qq.prompt, 'kind', qq.kind, 'points', qq.points,
           'image_url', qq.image_url,
           'answers', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'label', a.label)
                                                 order by case when q.shuffle then random() else a.sort_order end)
                                  from quiz_answers a where a.question_id = qq.id), '[]'::jsonb))
           order by case when q.shuffle then random() else qq.sort_order end), '[]'::jsonb)
    into v_questions
    from quiz_questions qq where qq.quiz_id = p_quiz;

  return jsonb_build_object(
    'is_open', q.status = 'open'
               and (q.opens_at is null or q.opens_at <= now())
               and (q.closes_at is null or q.closes_at > now()),
    'attempts_used', v_used,
    'attempts_allowed', q.attempts_allowed,
    'time_limit_s', q.time_limit_s,
    'question_time_s', q.question_time_s,
    'questions', v_questions);
end $$;

create or replace function submit_quiz_attempt(p_quiz uuid, p_responses jsonb, p_duration_s int default null)
returns jsonb language plpgsql security definer set search_path = public, app as $$
declare
  q quizzes; v_member uuid; v_used int; v_attempt uuid;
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
  if q.closes_at is not null and q.closes_at <= now() then raise exception 'this quiz has closed'; end if;

  select count(*) into v_used from quiz_attempts
   where quiz_id = p_quiz and membership_id = v_member and submitted_at is not null;
  if v_used >= q.attempts_allowed then
    raise exception 'you have used all % attempt(s) for this quiz', q.attempts_allowed;
  end if;

  insert into quiz_attempts (quiz_id, membership_id, duration_s, started_at, submitted_at)
  values (p_quiz, v_member, p_duration_s,
          now() - make_interval(secs => coalesce(p_duration_s, 0)), now())
  returning id into v_attempt;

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
      v_ok := null;  -- free response: graded by hand
    else
      v_ok := cardinality(v_chosen) > 0 and v_chosen @> v_correct and v_correct @> v_chosen;
    end if;

    if v_ok then v_score := v_score + qq.points; end if;

    insert into quiz_responses (attempt_id, question_id, answer_ids, text_answer, is_correct, points)
    values (v_attempt, qq.id, v_chosen, nullif(v_resp->>'text_answer',''), v_ok,
            case when v_ok then qq.points else 0 end);
  end loop;

  update quiz_attempts set score = v_score, max_score = v_max where id = v_attempt;

  return jsonb_build_object('attempt_id', v_attempt, 'score', v_score, 'max_score', v_max,
                            'show_answers', q.show_answers, 'pass_mark', q.pass_mark);
end $$;

grant execute on function get_quiz_play(uuid) to authenticated;
grant execute on function submit_quiz_attempt(uuid, jsonb, int) to authenticated;

-- ----------------------------------------------------------- ELECTIONS --
do $$ declare r record; begin
  for r in select policyname from pg_policies where tablename = 'election_candidates' and cmd <> 'SELECT' loop
    execute format('drop policy %I on election_candidates', r.policyname);
  end loop;
end $$;

create policy election_candidates_manage on election_candidates for all
  using (exists (select 1 from election_positions ep join elections e on e.id = ep.election_id
                  where ep.id = election_candidates.election_position_id
                    and app.has_perm(e.set_id, 'elections.manage')))
  with check (exists (select 1 from election_positions ep join elections e on e.id = ep.election_id
                  where ep.id = election_candidates.election_position_id
                    and app.has_perm(e.set_id, 'elections.manage')));

-- A candidate may withdraw while still pending.
create policy election_candidates_withdraw on election_candidates for delete
  using (status = 'pending' and exists (
    select 1 from set_memberships m where m.id = election_candidates.membership_id and m.user_id = auth.uid()));

create or replace function set_election_stage(p_election uuid, p_stage election_stage)
returns void language plpgsql security definer set search_path = public, app as $$
declare e elections;
begin
  select * into e from elections where id = p_election for update;
  if not found then raise exception 'election not found'; end if;
  if not (app.has_perm(e.set_id, 'elections.manage') or
          (p_stage = 'published' and app.has_perm(e.set_id, 'elections.publish'))) then
    raise exception 'you do not have permission to manage this election';
  end if;
  if e.stage in ('published','cancelled') and p_stage <> e.stage then
    raise exception 'this election is % and can no longer change stage', e.stage;
  end if;
  if p_stage = 'voting' and not exists (
       select 1 from election_positions ep join election_candidates c on c.election_position_id = ep.id
        where ep.election_id = p_election and c.status = 'approved') then
    raise exception 'approve at least one candidate before opening voting';
  end if;

  update elections
     set stage = p_stage,
         nominations_open_at = case when p_stage = 'nominations' and (nominations_open_at is null or nominations_open_at > now()) then now() else nominations_open_at end,
         voting_opens_at = case when p_stage = 'voting' and (voting_opens_at is null or voting_opens_at > now()) then now() else voting_opens_at end,
         voting_closes_at = case when p_stage = 'voting' and voting_closes_at is not null and voting_closes_at <= now() then null
                                 when p_stage in ('counting','published') and (voting_closes_at is null or voting_closes_at > now()) then now()
                                 else voting_closes_at end,
         results_published_at = case when p_stage = 'published' then now() else results_published_at end,
         published_by = case when p_stage = 'published' then auth.uid() else published_by end,
         eligible_count = case when p_stage = 'voting'
                               then (select count(*) from set_memberships m where m.set_id = e.set_id and m.status = 'active')
                               else eligible_count end
   where id = p_election;
end $$;

create or replace function nominate_candidate(
  p_position uuid, p_membership uuid default null, p_manifesto text default null)
returns uuid language plpgsql security definer set search_path = public, app as $$
declare e elections; v_self uuid; v_target uuid; v_is_mgr boolean; v_id uuid;
begin
  select el.* into e from elections el join election_positions ep on ep.election_id = el.id where ep.id = p_position;
  if not found then raise exception 'position not found'; end if;
  v_is_mgr := app.has_perm(e.set_id, 'elections.manage');
  v_self := app.membership_id(e.set_id);
  v_target := coalesce(p_membership, v_self);

  if v_target is null then raise exception 'you are not an active member of this set'; end if;
  if not exists (select 1 from set_memberships where id = v_target and set_id = e.set_id and status = 'active') then
    raise exception 'that person is not an active member of this set';
  end if;

  if v_is_mgr then
    if e.stage not in ('draft','nominations','campaign') then
      raise exception 'candidates can only be added before voting starts';
    end if;
  else
    if v_target <> v_self then raise exception 'you can only nominate yourself'; end if;
    if e.stage <> 'nominations' then raise exception 'nominations are not open'; end if;
  end if;

  insert into election_candidates (election_position_id, membership_id, manifesto, nominated_by, status, reviewed_by)
  values (p_position, v_target, nullif(trim(p_manifesto), ''), auth.uid(),
          case when v_is_mgr then 'approved' else 'pending' end,
          case when v_is_mgr then auth.uid() else null end)
  returning id into v_id;
  return v_id;
exception when unique_violation then
  raise exception 'already a candidate for this position';
end $$;

create or replace function review_candidate(p_candidate uuid, p_status text)
returns void language plpgsql security definer set search_path = public, app as $$
declare v_set uuid; v_stage election_stage;
begin
  if p_status not in ('approved','rejected','pending') then raise exception 'invalid status'; end if;
  select e.set_id, e.stage into v_set, v_stage from election_candidates c
    join election_positions ep on ep.id = c.election_position_id
    join elections e on e.id = ep.election_id where c.id = p_candidate;
  if v_set is null then raise exception 'candidate not found'; end if;
  if not app.has_perm(v_set, 'elections.manage') then raise exception 'not allowed'; end if;
  if v_stage in ('voting','counting','published') then raise exception 'candidates are locked once voting starts'; end if;
  update election_candidates set status = p_status, reviewed_by = auth.uid() where id = p_candidate;
end $$;

create or replace function cast_election_ballot(p_election uuid, p_choices jsonb)
returns text language plpgsql security definer set search_path = public, app, extensions as $$
declare
  e elections; v_member uuid; v_ballot election_ballots; c jsonb; v_anon boolean;
  v_pos uuid; v_cand uuid; v_seen uuid[] := '{}';
begin
  select * into e from elections where id = p_election;
  if not found then raise exception 'election not found'; end if;
  if e.stage <> 'voting' then raise exception 'voting is not currently open'; end if;
  if e.voting_opens_at is not null and now() < e.voting_opens_at then raise exception 'voting has not opened'; end if;
  if e.voting_closes_at is not null and now() > e.voting_closes_at then raise exception 'voting has closed'; end if;

  v_member := app.membership_id(e.set_id);
  if v_member is null then raise exception 'you are not an active member of this set'; end if;
  if e.department_id is not null and not app.is_department_member(e.department_id) then
    raise exception 'this election is restricted to department members';
  end if;
  if exists (select 1 from election_ballots where election_id = p_election and membership_id = v_member) then
    raise exception 'you have already voted in this election';
  end if;

  -- Validate every choice before writing anything.
  for c in select * from jsonb_array_elements(coalesce(p_choices, '[]'::jsonb)) loop
    v_pos := (c->>'position_id')::uuid;
    v_cand := nullif(c->>'candidate_id','')::uuid;
    if not exists (select 1 from election_positions where id = v_pos and election_id = p_election) then
      raise exception 'invalid position on ballot';
    end if;
    if v_pos = any(v_seen) then raise exception 'one choice per position'; end if;
    v_seen := v_seen || v_pos;
    if v_cand is not null and not exists (
         select 1 from election_candidates where id = v_cand and election_position_id = v_pos and status = 'approved') then
      raise exception 'invalid candidate on ballot';
    end if;
  end loop;

  insert into election_ballots (election_id, membership_id)
  values (p_election, v_member) returning * into v_ballot;
  v_anon := e.is_anonymous;

  for c in select * from jsonb_array_elements(coalesce(p_choices, '[]'::jsonb)) loop
    insert into election_votes (election_id, election_position_id, candidate_id, ballot_id,
                                voter_membership_id, is_abstention)
    values (p_election, (c->>'position_id')::uuid, nullif(c->>'candidate_id','')::uuid,
            case when v_anon then null else v_ballot.id end,
            case when v_anon then null else v_member end,
            nullif(c->>'candidate_id','') is null);
  end loop;

  return v_ballot.receipt;
end $$;

grant execute on function set_election_stage(uuid, election_stage) to authenticated;
grant execute on function nominate_candidate(uuid, uuid, text) to authenticated;
grant execute on function review_candidate(uuid, text) to authenticated;
