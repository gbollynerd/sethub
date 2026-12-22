-- 0099: groundwork for fair quiz standings, class lists, and a safer dashboard.
-- Additive: safe to run before the app that uses it is deployed.

-- A set-aside attempt still counts as used, but not in any score or standing.
alter table public.quiz_attempts add column if not exists voided_at timestamptz;
alter table public.quiz_attempts add column if not exists void_reason text;

-- "I was a day student" / "I don't remember": answered, with nothing to store.
alter table public.set_memberships add column if not exists profile_na text[] not null default '{}';

-- Classes (SS3 Science A, SS3 Gold…), named by the admin like houses and hostels.
create table if not exists public.institution_classes (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 60),
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);
create unique index if not exists institution_classes_name_key on public.institution_classes (institution_id, lower(name));
alter table public.institution_classes enable row level security;
revoke all on public.institution_classes from anon, public;
grant select, insert, update, delete on public.institution_classes to authenticated;
drop policy if exists institution_classes_select on public.institution_classes;
create policy institution_classes_select on public.institution_classes for select to authenticated using (true);
drop policy if exists institution_classes_insert on public.institution_classes;
create policy institution_classes_insert on public.institution_classes for insert to authenticated with check (app.can_manage_institution(institution_id));
drop policy if exists institution_classes_update on public.institution_classes;
create policy institution_classes_update on public.institution_classes for update to authenticated using (app.can_manage_institution(institution_id)) with check (app.can_manage_institution(institution_id));
drop policy if exists institution_classes_delete on public.institution_classes;
create policy institution_classes_delete on public.institution_classes for delete to authenticated using (app.can_manage_institution(institution_id));

-- Members store the class by name, so a rename follows through to profiles.
create or replace function app.on_class_renamed() returns trigger
language plpgsql security definer set search_path to 'public', 'app' as $$
begin
  if new.name is distinct from old.name then
    update set_memberships m set class_arm = new.name
      from sets s where s.id = m.set_id and s.institution_id = new.institution_id and m.class_arm = old.name;
  end if;
  return null;
end $$;
revoke execute on function app.on_class_renamed() from public, anon, authenticated;
drop trigger if exists trg_class_renamed on public.institution_classes;
create trigger trg_class_renamed after update on public.institution_classes for each row execute function app.on_class_renamed();

CREATE OR REPLACE FUNCTION public.reorder_items(p_kind text, p_ids uuid[])
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO 'public', 'app'
AS $function$
declare n int; expected int := coalesce(array_length(p_ids, 1), 0);
begin
  if expected = 0 then return 0; end if;
  if expected > 300 then raise exception 'Too many items to reorder at once.'; end if;
  if (select count(distinct x) from unnest(p_ids) x) <> expected then
    raise exception 'Each item can only appear once.';
  end if;
  if p_kind = 'house' then
    update institution_houses t set sort_order = o.ord from unnest(p_ids) with ordinality o(id, ord) where t.id = o.id;
  elsif p_kind = 'hostel' then
    update institution_hostels t set sort_order = o.ord from unnest(p_ids) with ordinality o(id, ord) where t.id = o.id;
  elsif p_kind = 'class' then
    update institution_classes t set sort_order = o.ord from unnest(p_ids) with ordinality o(id, ord) where t.id = o.id;
  elsif p_kind = 'exco_position' then
    update exco_positions t set rank = o.ord * 10 from unnest(p_ids) with ordinality o(id, ord) where t.id = o.id;
  elsif p_kind = 'role' then
    update set_roles t set rank = o.ord * 10 from unnest(p_ids) with ordinality o(id, ord)
     where t.id = o.id and not t.is_owner_role;
  elsif p_kind = 'link' then
    update useful_links t set sort_order = o.ord from unnest(p_ids) with ordinality o(id, ord) where t.id = o.id;
  elsif p_kind = 'election_position' then
    update election_positions t set sort_order = o.ord from unnest(p_ids) with ordinality o(id, ord) where t.id = o.id;
  else
    raise exception 'Unknown list: %', p_kind;
  end if;
  get diagnostics n = row_count;
  if n <> expected then
    raise exception 'You do not have permission to reorder this list.';
  end if;
  return n;
end $function$;

CREATE OR REPLACE FUNCTION public.join_options(p_token text DEFAULT NULL::text, p_set uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'app'
AS $function$
  with target as (
    select s.* from sets s
     where (p_token is not null and s.id = (
              select i.set_id from invites i
               where (i.token = p_token or i.code = upper(p_token)) and i.revoked_at is null))
        or (p_token is null and p_set is not null and s.id = p_set
            and (s.discoverable or app.is_set_member(s.id)))
     limit 1
  )
  select jsonb_build_object(
    'uses_course', coalesce((select inst.has_departments from institutions inst where inst.id = t.institution_id), false),
    'department_required', t.departments_enabled and t.department_required,
    'departments', coalesce((
      select jsonb_agg(jsonb_build_object('id', d.id, 'name', d.name) order by d.name)
        from set_departments d
       where t.departments_enabled and d.set_id = t.id and d.archived_at is null
         and d.is_visible_to_set and d.join_policy in ('open', 'request')), '[]'::jsonb),
    'classes', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name) order by c.sort_order, c.name)
        from institution_classes c where c.institution_id = t.institution_id), '[]'::jsonb),
    'houses', coalesce((
      select jsonb_agg(jsonb_build_object('id', h.id, 'name', h.name) order by h.sort_order, h.name)
        from institutions inst join institution_houses h on h.institution_id = inst.id
       where inst.id = t.institution_id and inst.has_houses), '[]'::jsonb),
    'hostels', coalesce((
      select jsonb_agg(jsonb_build_object('id', h.id, 'name', h.name) order by h.sort_order, h.name)
        from institutions inst join institution_hostels h on h.institution_id = inst.id
       where inst.id = t.institution_id and inst.has_hostels), '[]'::jsonb)
  )
  from target t;
$function$;

CREATE OR REPLACE FUNCTION public.join_set(p_set_id uuid, p_department_id uuid DEFAULT NULL::uuid, p_profile jsonb DEFAULT '{}'::jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'app', 'extensions'
AS $function$
declare s sets; v_existing set_memberships; v_membership uuid; v_status membership_status;
begin
  if auth.uid() is null then raise exception 'authentication required'; end if;
  perform set_config('app.membership_rpc', 'on', true);
  select * into s from sets where id = p_set_id;
  if not found then raise exception 'set not found'; end if;

  select * into v_existing from set_memberships where set_id = p_set_id and user_id = auth.uid();
  if found and v_existing.status = 'suspended' then
    raise exception 'Your membership in this set is suspended. Please contact the set administrators.';
  end if;
  if found and v_existing.status in ('active','pending') then
    return v_existing.id;
  end if;

  if s.join_policy = 'closed' then raise exception 'this set is not accepting new members'; end if;

  v_status := (case
                 when found and v_existing.status = 'removed' then 'pending'
                 when s.join_policy = 'open' then 'active'
                 else 'pending' end)::membership_status;

  insert into set_memberships (
    set_id, user_id, status, nickname, student_id, class_arm, course,
    admission_year, graduation_year, department_id, house_id, hostel_id,
    was_prefect, prefect_position, school_name_used
  ) values (
    p_set_id, auth.uid(), v_status,
    nullif(p_profile->>'nickname',''), nullif(p_profile->>'student_id',''),
    nullif(p_profile->>'class_arm',''), nullif(p_profile->>'course',''),
    nullif(p_profile->>'admission_year','')::int,
    coalesce(nullif(p_profile->>'graduation_year','')::int, s.graduation_year),
    p_department_id,
    nullif(p_profile->>'house_id','')::uuid, nullif(p_profile->>'hostel_id','')::uuid,
    coalesce((p_profile->>'was_prefect')::boolean, false),
    nullif(p_profile->>'prefect_position',''), nullif(p_profile->>'school_name_used','')
  )
  on conflict (set_id, user_id) do update set status = excluded.status
  returning id into v_membership;

  -- Things the member said don't apply to them (e.g. day students have no hostel).
  update set_memberships
     set profile_na = coalesce((select array_agg(distinct x) from jsonb_array_elements_text(
           case when jsonb_typeof(p_profile->'not_applicable') = 'array' then p_profile->'not_applicable' else '[]'::jsonb end) x
          where x in ('class', 'house', 'hostel')), '{}')
   where id = v_membership and user_id = auth.uid();

  if v_status = 'active' then
    if p_department_id is not null then perform join_department(p_department_id, true); end if;
    insert into activity_feed (set_id, actor_id, verb, object_type, object_id, icon)
    values (p_set_id, auth.uid(), 'joined the set', 'membership', v_membership, 'user-plus');
  end if;

  return v_membership;
end $function$;

CREATE OR REPLACE FUNCTION public.redeem_invite(p_token text, p_profile jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'app', 'extensions'
AS $function$
declare
  i invites;
  s sets;
  v_existing set_memberships;
  v_found boolean;
  v_membership uuid;
  v_status membership_status;
  v_dept uuid;
  v_house uuid;
  v_hostel uuid;
begin
  if auth.uid() is null then raise exception 'authentication required'; end if;
  perform set_config('app.membership_rpc', 'on', true);

  select * into i from invites
   where (token = p_token or code = upper(p_token)) for update;
  if not found then raise exception 'invite not found'; end if;
  if i.revoked_at is not null then raise exception 'this invite has been revoked'; end if;
  if i.expires_at is not null and i.expires_at <= now() then raise exception 'this invite has expired'; end if;
  if i.max_uses is not null and i.use_count >= i.max_uses then raise exception 'this invite has been fully used'; end if;
  select * into s from sets where id = i.set_id;

  v_dept := case when i.scope = 'department' then i.department_id
                 else nullif(p_profile->>'department_id', '')::uuid end;
  if v_dept is not null and not exists (
       select 1 from set_departments d where d.id = v_dept and d.set_id = i.set_id) then
    raise exception 'Choose one of this set''s departments.';
  end if;

  v_house := nullif(p_profile->>'house_id', '')::uuid;
  if v_house is not null and not exists (
       select 1 from institution_houses h where h.id = v_house and h.institution_id = s.institution_id) then
    raise exception 'Choose one of your school''s houses.';
  end if;
  v_hostel := nullif(p_profile->>'hostel_id', '')::uuid;
  if v_hostel is not null and not exists (
       select 1 from institution_hostels h where h.id = v_hostel and h.institution_id = s.institution_id) then
    raise exception 'Choose one of your school''s hostels.';
  end if;

  select * into v_existing from set_memberships
   where set_id = i.set_id and user_id = auth.uid();
  v_found := found;

  if v_found and v_existing.status = 'suspended' then
    raise exception 'Your membership in this set is suspended. Please contact the set administrators.';
  end if;

  if v_found and v_existing.status in ('active', 'pending') then
    v_membership := v_existing.id;
    if v_dept is not null and v_existing.department_id is null then
      update set_memberships set department_id = v_dept where id = v_membership;
    end if;
  else
    if v_dept is null and s.departments_enabled and s.department_required then
      raise exception 'Choose your department.';
    end if;
    v_status := (case
                   when v_found and v_existing.status = 'removed' then 'pending'
                   when i.auto_approve then 'active'
                   else 'pending' end)::membership_status;

    insert into set_memberships (set_id, user_id, status, invited_by, invite_id,
                                 approved_at, nickname, student_id, course, class_arm,
                                 department_id, house_id, hostel_id)
    values (i.set_id, auth.uid(), v_status, i.created_by, i.id,
            case when v_status = 'active' then now() else null end,
            nullif(p_profile->>'nickname',''), nullif(p_profile->>'student_id',''),
            nullif(p_profile->>'course',''), nullif(p_profile->>'class_arm',''),
            v_dept, v_house, v_hostel)
    on conflict (set_id, user_id) do update
      set status = excluded.status, invite_id = excluded.invite_id,
          invited_by = excluded.invited_by, approved_at = excluded.approved_at,
          department_id = coalesce(excluded.department_id, set_memberships.department_id),
          house_id = coalesce(excluded.house_id, set_memberships.house_id),
          hostel_id = coalesce(excluded.hostel_id, set_memberships.hostel_id)
    returning id into v_membership;

  -- Things the member said don't apply to them (e.g. day students have no hostel).
  update set_memberships
     set profile_na = coalesce((select array_agg(distinct x) from jsonb_array_elements_text(
           case when jsonb_typeof(p_profile->'not_applicable') = 'array' then p_profile->'not_applicable' else '[]'::jsonb end) x
          where x in ('class', 'house', 'hostel')), '{}')
   where id = v_membership and user_id = auth.uid();

  end if;

  if i.grant_role_id is not null then
    insert into member_roles (membership_id, role_id, status, assigned_by)
    values (v_membership, i.grant_role_id, 'accepted', i.created_by) on conflict do nothing;
  end if;

  if v_dept is not null then
    perform app.enroll_department(v_membership, v_dept);
  end if;

  if i.scope = 'group' and i.group_id is not null then
    insert into group_members (group_id, membership_id, status, invited_by)
    values (i.group_id, v_membership, 'active', i.created_by) on conflict do nothing;
  elsif i.scope = 'channel' and i.channel_id is not null then
    insert into channel_members (channel_id, membership_id)
    values (i.channel_id, v_membership) on conflict do nothing;
  end if;

  update exco_appointments
     set membership_id = v_membership, status = 'accepted', responded_at = now()
   where invite_id = i.id and membership_id is null;

  update invites set use_count = use_count + 1 where id = i.id;
  insert into invite_redemptions (invite_id, user_id) values (i.id, auth.uid())
  on conflict do nothing;

  return jsonb_build_object(
    'set_id', i.set_id, 'membership_id', v_membership,
    'department_id', v_dept, 'scope', i.scope,
    'status', (select status from set_memberships where id = v_membership));
end $function$;

-- Standings: set-aside attempts don't count, department quizzes count only for
-- that department, and a replay can't improve the time of a score you already had.
CREATE OR REPLACE FUNCTION public.quiz_standings(p_set uuid, p_since timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS TABLE(membership_id uuid, name text, avatar_url text, points numeric, max_points numeric, quizzes_played integer, avg_secs integer, rank integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'app'
AS $function$
  with best as (
    select distinct on (a.membership_id, a.quiz_id)
           a.membership_id, a.quiz_id, a.score, a.max_score, a.duration_s
      from quiz_attempts a
      join quizzes q on q.id = a.quiz_id
     where q.set_id = p_set and a.submitted_at is not null and a.voided_at is null
       and (q.department_id is null or app.is_department_member(q.department_id, auth.uid()))
       and (p_since is null or a.submitted_at >= p_since)
       and app.is_set_member(p_set, auth.uid())
     order by a.membership_id, a.quiz_id, a.score desc, a.submitted_at asc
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
$function$;

CREATE OR REPLACE FUNCTION public.quiz_overview(p_set uuid)
 RETURNS TABLE(quiz_id uuid, players integer, my_best numeric, my_max numeric, my_attempts integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'app'
AS $function$
  select q.id,
         (select count(distinct a.membership_id)::int from quiz_attempts a
           where a.quiz_id = q.id and a.submitted_at is not null and a.voided_at is null),
         (select max(a.score) from quiz_attempts a
           where a.quiz_id = q.id and a.submitted_at is not null and a.voided_at is null and a.membership_id = app.membership_id(p_set, auth.uid())),
         (select max(a.max_score) from quiz_attempts a
           where a.quiz_id = q.id and a.submitted_at is not null and a.membership_id = app.membership_id(p_set, auth.uid())),
         (select count(*)::int from quiz_attempts a
           where a.quiz_id = q.id and a.submitted_at is not null and a.membership_id = app.membership_id(p_set, auth.uid()))
    from quizzes q
   where q.set_id = p_set and (q.department_id is null or app.is_department_member(q.department_id, auth.uid())) and app.is_set_member(p_set, auth.uid());
$function$;

CREATE OR REPLACE FUNCTION public.quiz_question_stats(p_quiz uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'app'
AS $function$
declare q quizzes;
begin
  select * into q from quizzes where id = p_quiz;
  if not found then raise exception 'quiz not found'; end if;
  if not app.can_host_quizzes(q.set_id) then raise exception 'only quiz hosts can see question stats'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', qq.id, 'prompt', qq.prompt, 'position', qq.sort_order,
             'answered', (select count(*) from quiz_responses r join quiz_attempts a on a.id = r.attempt_id
                           where r.question_id = qq.id and a.submitted_at is not null and a.voided_at is null),
             'correct', (select count(*) from quiz_responses r join quiz_attempts a on a.id = r.attempt_id
                          where r.question_id = qq.id and a.submitted_at is not null and a.voided_at is null and r.is_correct),
             'answers', coalesce((select jsonb_agg(jsonb_build_object(
                          'id', an.id, 'label', an.label, 'is_correct', an.is_correct,
                          'picks', (select count(*) from quiz_responses r join quiz_attempts a on a.id = r.attempt_id
                                     where r.question_id = qq.id and a.submitted_at is not null and a.voided_at is null and an.id = any(r.answer_ids)))
                          order by an.sort_order)
                        from quiz_answers an where an.question_id = qq.id), '[]'::jsonb))
           order by qq.sort_order)
      from quiz_questions qq where qq.quiz_id = p_quiz), '[]'::jsonb);
end $function$;

-- Dashboard: say which calendar items have no time, keep department items to that
-- department, and don't count extra contributions towards the collection rate.
CREATE OR REPLACE FUNCTION public.set_dashboard(p_set_id uuid, p_department_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'app'
AS $function$
declare v_membership uuid; v jsonb;
begin
  v_membership := app.membership_id(p_set_id);
  if v_membership is null then raise exception 'not a member of this set'; end if;

  select jsonb_build_object(
    'member_count', (select count(*) from set_memberships where set_id = p_set_id and status = 'active'),
    'pending_members', (select count(*) from set_memberships where set_id = p_set_id and status = 'pending'),
    'new_members_30d', (select count(*) from set_memberships
                         where set_id = p_set_id and status = 'active' and joined_at > now() - interval '30 days'),
    'department_count', (select count(*) from set_departments where set_id = p_set_id and archived_at is null),
    'my_outstanding', coalesce((select sum(balance) from dues_assignments
                                 where membership_id = v_membership and balance > 0), 0),
    'balance', coalesce((select balance from set_finance_summary where set_id = p_set_id), 0),
    'total_income', coalesce((select total_income from set_finance_summary where set_id = p_set_id), 0),
    'total_expense', coalesce((select total_expense from set_finance_summary where set_id = p_set_id), 0),
    'outstanding_total', coalesce((select sum(a.balance) from dues_assignments a
                                    join set_memberships m on m.id = a.membership_id
                                   where m.set_id = p_set_id and a.balance > 0), 0),
    'collection_rate', coalesce((select case when sum(expected_total) > 0
                    then round((sum(collected_total) - coalesce((select sum(-a.balance) from dues_assignments a join dues d on d.id = a.dues_id
                                 where d.set_id = p_set_id and a.balance < 0), 0)) / sum(expected_total) * 100, 1) else 0 end
          from dues where set_id = p_set_id), 0),
    'upcoming_events', (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from (
        select e.id, e.title, e.starts_at, e.location_name, e.category, e.going_count, e.is_virtual
          from events e
         where e.set_id = p_set_id and e.starts_at > now()
           and (p_department_id is null or e.department_id is null or e.department_id = p_department_id)
         order by e.starts_at limit 5) x),
    'calendar', (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from (
        select c.source_type, c.source_id, c.title, c.subtitle, c.starts_at, c.all_day, c.color, c.icon, c.href
          from calendar_entries c
         where c.set_id = p_set_id and c.starts_at > now() - interval '1 day'
           and (c.department_id is null or app.is_department_member(c.department_id))
         order by c.starts_at limit 8) x),
    'announcements', (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from (
        select a.id, a.title, a.summary, a.priority, a.publish_at, a.is_pinned
          from announcements a
         where a.set_id = p_set_id and a.publish_at <= now()
           and (a.department_id is null or a.department_id = p_department_id)
         order by a.is_pinned desc, a.publish_at desc limit 5) x),
    'active_elections', (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from (
        select e.id, e.title, e.stage, e.voting_opens_at, e.voting_closes_at,
               exists (select 1 from election_ballots b
                        where b.election_id = e.id and b.membership_id = v_membership) as has_voted
          from elections e
         where e.set_id = p_set_id and e.stage in ('nominations','campaign','voting')
           and (e.department_id is null or app.is_department_member(e.department_id))
         order by e.voting_opens_at limit 3) x),
    'open_polls', (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from (
        select p.id, p.question, p.closes_at, p.vote_count,
               exists (select 1 from poll_votes pv
                        where pv.poll_id = p.id and pv.membership_id = v_membership) as has_voted
          from polls p
         where p.set_id = p_set_id and p.status = 'open'
           and (p.department_id is null or app.is_department_member(p.department_id))
           and (p.closes_at is null or p.closes_at > now())
         order by p.created_at desc limit 3) x),
    'projects', (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from (
        select p.id, p.title, p.status, p.estimated_cost, p.raised_amount, p.currency,
               case when p.estimated_cost > 0
                    then round(p.raised_amount / p.estimated_cost * 100, 1) else 0 end as funded_pct
          from projects p join project_sets ps on ps.project_id = p.id
         where ps.set_id = p_set_id and p.status in ('approved','fundraising','in_progress')
         order by p.created_at desc limit 4) x),
    'activity', (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from (
        select af.verb, af.object_label, af.href, af.icon, af.created_at,
               af.actor_id, pr.display_name as actor, pr.avatar_url
          from activity_feed af left join profiles pr on pr.id = af.actor_id
         where af.set_id = p_set_id and app.can_see_activity(af.department_id, af.group_id, af.channel_id) order by af.created_at desc limit 8) x),
    'unread_messages', (select count(*)::int from messages ms
        join channels c on c.id = ms.channel_id
        join channel_members cm on cm.channel_id = c.id and cm.membership_id = v_membership
       where c.set_id = p_set_id and ms.created_at > coalesce(cm.last_read_at, now() - interval '30 days')
         and ms.author_id <> auth.uid())
  ) into v;
  return v;
end $function$;
