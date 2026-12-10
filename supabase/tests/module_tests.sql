-- SetHub module test suite — see README.md. Safe to re-run: cleans up after itself.
create temp table if not exists t_res(n int, module text, test text, expect text, got text);
truncate t_res;
do $$
declare
  S uuid := '10dc7b26-c83b-4e6b-b842-a846172ccbb7';
  OWNER uuid := '11111111-1111-4111-8111-111111111111';
  MEMBER uuid := '22222222-2222-4222-8222-222222222222';
  M_MEM uuid := '0ce33737-239d-49fa-af2b-a67553f480c1';
  res text := '';
  v_ann uuid; v_poll uuid; o1 uuid; o2 uuid; v_grp uuid; v_quiz uuid; v_q uuid; v_a1 uuid; v_a2 uuid;
  v_el uuid; v_pos uuid; v_pos2 uuid; v_cand uuid; v_proj uuid; n int; t text;
begin
  -- ANNOUNCEMENTS
  perform set_config('request.jwt.claims', json_build_object('sub',OWNER,'role','authenticated')::text, true);
  execute 'set local role authenticated';
  begin
    insert into announcements (set_id, title, body, summary, priority, audience, status, broadcast)
    values (S,'ZZTEST announcement','Body','Body','normal','set','open','{in_app}') returning id into v_ann;
    res := res || '~ANN|Owner posts announcement|allowed|allowed';
  exception when others then res := res || '~ANN|Owner posts announcement|allowed|ERROR ' || sqlerrm; end;
  begin
    update announcements set title='ZZTEST announcement (edited)' where id=v_ann; get diagnostics n = row_count;
    res := res || '~ANN|Owner edits announcement|1 row|' || n || ' row';
  exception when others then res := res || '~ANN|Owner edits announcement|1 row|ERROR ' || sqlerrm; end;
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub',MEMBER,'role','authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from announcements where id=v_ann;
  res := res || '~ANN|Member can read it|1|' || n;
  begin
    insert into announcements (set_id, title, body, audience, status) values (S,'ZZTEST member post','x','set','open');
    res := res || '~ANN|Member posts announcement|denied|ALLOWED';
  exception when others then res := res || '~ANN|Member posts announcement|denied|denied'; end;
  update announcements set title='hacked' where id=v_ann; get diagnostics n = row_count;
  res := res || '~ANN|Member edits owner''s announcement|0 rows|' || n || ' rows';
  delete from announcements where id=v_ann; get diagnostics n = row_count;
  res := res || '~ANN|Member deletes owner''s announcement|0 rows|' || n || ' rows';
  execute 'reset role';

  -- POLLS
  perform set_config('request.jwt.claims', json_build_object('sub',OWNER,'role','authenticated')::text, true);
  execute 'set local role authenticated';
  insert into polls (set_id, question, kind, max_choices, is_anonymous, status) values (S,'ZZTEST poll?','single',1,true,'open') returning id into v_poll;
  insert into poll_options (poll_id,label,sort_order) values (v_poll,'Yes',0) returning id into o1;
  insert into poll_options (poll_id,label,sort_order) values (v_poll,'No',1) returning id into o2;
  res := res || '~POLL|Owner creates poll with 2 options|allowed|allowed';
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub',MEMBER,'role','authenticated')::text, true);
  execute 'set local role authenticated';
  begin insert into poll_votes (poll_id, option_id, membership_id) values (v_poll,o1,M_MEM);
    res := res || '~POLL|Member votes|allowed|allowed';
  exception when others then res := res || '~POLL|Member votes|allowed|ERROR ' || sqlerrm; end;
  begin insert into poll_votes (poll_id, option_id, membership_id) values (v_poll,o2,M_MEM);
    res := res || '~POLL|Member votes twice on single-choice|blocked|ALLOWED';
  exception when others then res := res || '~POLL|Member votes twice on single-choice|blocked|blocked'; end;
  begin insert into polls (set_id, question, status) values (S,'ZZTEST member poll','open');
    res := res || '~POLL|Member creates poll|denied|ALLOWED';
  exception when others then res := res || '~POLL|Member creates poll|denied|denied'; end;
  execute 'reset role';
  select vote_count into n from polls where id=v_poll;
  res := res || '~POLL|Vote counter updates|1|' || n;
  update polls set status='closed' where id=v_poll;
  delete from poll_votes where poll_id=v_poll;
  perform set_config('request.jwt.claims', json_build_object('sub',MEMBER,'role','authenticated')::text, true);
  execute 'set local role authenticated';
  begin insert into poll_votes (poll_id, option_id, membership_id) values (v_poll,o1,M_MEM);
    res := res || '~POLL|Vote on closed poll|blocked|ALLOWED';
  exception when others then res := res || '~POLL|Vote on closed poll|blocked|blocked'; end;
  execute 'reset role';

  -- COMMITTEES (groups)
  perform set_config('request.jwt.claims', json_build_object('sub',OWNER,'role','authenticated')::text, true);
  execute 'set local role authenticated';
  begin insert into groups (set_id,name,slug,kind,visibility,auto_channel,created_by)
        values (S,'ZZTEST Committee','zztest-committee','committee','public',true,OWNER) returning id into v_grp;
    res := res || '~GROUP|Owner creates committee|allowed|allowed';
  exception when others then res := res || '~GROUP|Owner creates committee|allowed|ERROR ' || sqlerrm; end;
  execute 'reset role';
  select count(*) into n from channels where id = (select channel_id from groups where id=v_grp);
  res := res || '~GROUP|Committee gets its own channel|1|' || n;
  perform set_config('request.jwt.claims', json_build_object('sub',MEMBER,'role','authenticated')::text, true);
  execute 'set local role authenticated';
  begin insert into group_members (group_id, membership_id, status) values (v_grp, M_MEM, 'active');
    res := res || '~GROUP|Member joins public committee|allowed|allowed';
  exception when others then res := res || '~GROUP|Member joins public committee|allowed|ERROR ' || sqlerrm; end;
  begin insert into groups (set_id,name,slug,kind,visibility) values (S,'ZZTEST member grp','zztest-mg','committee','public');
    res := res || '~GROUP|Member creates committee|denied|ALLOWED';
  exception when others then res := res || '~GROUP|Member creates committee|denied|denied'; end;
  execute 'reset role';

  -- QUIZZES
  perform set_config('request.jwt.claims', json_build_object('sub',OWNER,'role','authenticated')::text, true);
  execute 'set local role authenticated';
  insert into quizzes (set_id,title,kind,status,attempts_allowed,created_by) values (S,'ZZTEST quiz','trivia','draft',1,OWNER) returning id into v_quiz;
  insert into quiz_questions (quiz_id,prompt,kind,points) values (v_quiz,'2+2?','single',1) returning id into v_q;
  insert into quiz_answers (question_id,label,is_correct,sort_order) values (v_q,'4',true,0) returning id into v_a1;
  insert into quiz_answers (question_id,label,is_correct,sort_order) values (v_q,'5',false,1) returning id into v_a2;
  res := res || '~QUIZ|Owner builds quiz with question + answers|allowed|allowed';
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub',MEMBER,'role','authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from quiz_answers where question_id=v_q and is_correct;
  res := res || '~QUIZ|Member can read the answer key via API|0|' || n;
  begin insert into quiz_attempts (quiz_id, membership_id, score, max_score, submitted_at) values (v_quiz, M_MEM, 999, 1, now());
    res := res || '~QUIZ|Member writes own score directly|blocked|ALLOWED';
  exception when others then res := res || '~QUIZ|Member writes own score directly|blocked|blocked'; end;
  execute 'reset role';

  -- ELECTIONS
  perform set_config('request.jwt.claims', json_build_object('sub',OWNER,'role','authenticated')::text, true);
  execute 'set local role authenticated';
  insert into elections (set_id,title,stage,created_by) values (S,'ZZTEST election','draft',OWNER) returning id into v_el;
  insert into election_positions (election_id,title,seats,sort_order) values (v_el,'President',1,0) returning id into v_pos;
  insert into election_positions (election_id,title,seats,sort_order) values (v_el,'Treasurer',1,1) returning id into v_pos2;
  res := res || '~ELECT|Owner creates election + 2 positions|allowed|allowed';
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub',MEMBER,'role','authenticated')::text, true);
  execute 'set local role authenticated';
  begin insert into election_candidates (election_position_id, membership_id, status) values (v_pos, M_MEM, 'approved') returning id into v_cand;
    res := res || '~ELECT|Member self-approves as candidate|blocked|ALLOWED';
  exception when others then res := res || '~ELECT|Member self-approves as candidate|blocked|blocked'; end;
  begin t := cast_election_ballot(v_el, jsonb_build_array(jsonb_build_object('position_id',v_pos,'candidate_id',v_cand)));
    res := res || '~ELECT|Vote while election in draft|blocked|ALLOWED';
  exception when others then res := res || '~ELECT|Vote while election in draft|blocked|blocked'; end;
  execute 'reset role';
  -- (after 0027, candidates go through nominate_candidate(); this direct insert should fail)
  if v_cand is null then
    insert into election_candidates (election_position_id, membership_id, status) values (v_pos, M_MEM, 'approved') returning id into v_cand;
  end if;
  update elections set stage='voting' where id=v_el;
  perform set_config('request.jwt.claims', json_build_object('sub',MEMBER,'role','authenticated')::text, true);
  execute 'set local role authenticated';
  begin t := cast_election_ballot(v_el, jsonb_build_array(jsonb_build_object('position_id',v_pos2,'candidate_id',v_cand)));
    res := res || '~ELECT|Ballot puts President candidate under Treasurer|rejected|ACCEPTED';
  exception when others then res := res || '~ELECT|Ballot puts President candidate under Treasurer|rejected|rejected'; end;
  begin t := cast_election_ballot(v_el, jsonb_build_array(jsonb_build_object('position_id',v_pos,'candidate_id',v_cand)));
    t := cast_election_ballot(v_el, '[]'::jsonb);
    res := res || '~ELECT|Second ballot from same member|blocked|ALLOWED';
  exception when others then res := res || '~ELECT|Second ballot from same member|blocked|blocked'; end;
  execute 'reset role';

  -- PROJECTS
  perform set_config('request.jwt.claims', json_build_object('sub',OWNER,'role','authenticated')::text, true);
  execute 'set local role authenticated';
  begin v_proj := propose_project(S,'ZZTEST library','Summary','Desc','infrastructure','NGN',1000000,current_date,current_date+90,'Students','Campus',null,null,null,null,'[]'::jsonb);
    res := res || '~PROJ|Owner proposes school project|allowed|allowed';
  exception when others then res := res || '~PROJ|Owner proposes school project|allowed|ERROR ' || sqlerrm; end;
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub',MEMBER,'role','authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from projects where id=v_proj;
  res := res || '~PROJ|Member can see the project|1|' || n;
  update projects set title='hacked' where id=v_proj; get diagnostics n = row_count;
  res := res || '~PROJ|Member edits project|0 rows|' || n || ' rows';
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);

  -- CLEANUP
  delete from notifications where source_id in (v_ann, v_poll, v_grp, v_quiz, v_el, v_proj);
  delete from calendar_entries where source_id in (v_poll, v_quiz, v_el, v_proj, v_ann);
  delete from activity_feed where object_id in (v_ann, v_poll, v_grp, v_quiz, v_el, v_proj);
  delete from election_votes where election_id=v_el; delete from election_ballots where election_id=v_el;
  delete from elections where id=v_el;
  delete from quizzes where id=v_quiz;
  delete from poll_votes where poll_id=v_poll; delete from polls where id=v_poll;
  delete from channels where id = (select channel_id from groups where id=v_grp);
  delete from groups where id=v_grp;
  delete from announcements where id=v_ann;
  delete from projects where id=v_proj;

  insert into t_res select ord, split_part(x,'|',1), split_part(x,'|',2), split_part(x,'|',3), split_part(x,'|',4)
    from unnest(string_to_array(substr(res,2),'~')) with ordinality as u(x, ord);
end $$;
select n, module, test, expect, got, case when expect = got or got like expect || '%' then 'PASS' else 'FAIL' end as result
  from t_res order by n;
