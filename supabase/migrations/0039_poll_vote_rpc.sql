-- 0039 — Poll voting through one RPC; members can change their vote until the poll closes
--
-- Before: the app inserted poll_votes rows directly, and members could delete
-- their own votes at any time (even after a poll closed). Changing a vote was
-- impossible because the guard rejects a second single-choice row.
--
-- Now: cast_poll_vote(poll, options[]) replaces the caller's choices in one
-- transaction, only while the poll is open. Direct INSERT/DELETE on
-- poll_votes is removed for API users; reads are unchanged.
--
-- Also adds polls.audience: 'members' (everyone in the set or department)
-- or 'exco' (only members holding an accepted position in the current EXCO).

alter table public.polls
  add column if not exists audience text not null default 'members'
  check (audience in ('members', 'exco'));

create or replace function app.is_current_exco(p_set uuid, p_user uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public, app as $$
  select exists (
    select 1 from exco_appointments a
      join exco_terms t on t.id = a.term_id and t.is_current
      join set_memberships m on m.id = a.membership_id
     where t.set_id = p_set and a.status = 'accepted'
       and m.user_id = p_user and m.status = 'active');
$$;

create or replace function public.cast_poll_vote(p_poll uuid, p_options uuid[])
returns void
language plpgsql security definer set search_path = public, app as $$
declare
  p polls;
  v_member uuid;
  v_opts uuid[] := coalesce(array(select distinct unnest(p_options)), '{}');
  n_valid int;
begin
  if auth.uid() is null then raise exception 'Sign in to vote.'; end if;

  select * into p from polls where id = p_poll;
  if not found then raise exception 'Poll not found.'; end if;

  select id into v_member from set_memberships
   where set_id = p.set_id and user_id = auth.uid() and status = 'active';
  if v_member is null then raise exception 'Only members of this set can vote.'; end if;
  if p.department_id is not null and not app.is_department_member(p.department_id) then
    raise exception 'Only members of this department can vote.';
  end if;

  if p.audience = 'exco' and not app.is_current_exco(p.set_id) then
    raise exception 'Only current EXCO members can vote in this poll.';
  end if;
  if p.status <> 'open' then raise exception 'This poll is not open.'; end if;
  if p.opens_at > now() then raise exception 'This poll has not opened yet.'; end if;
  if p.closes_at is not null and p.closes_at <= now() then raise exception 'This poll has closed.'; end if;

  if cardinality(v_opts) = 0 then raise exception 'Choose an option.'; end if;
  if p.kind = 'single' and cardinality(v_opts) > 1 then raise exception 'Choose one option.'; end if;
  if p.kind = 'multiple' and cardinality(v_opts) > p.max_choices then
    raise exception 'Choose up to % options.', p.max_choices;
  end if;
  select count(*) into n_valid from poll_options where poll_id = p_poll and id = any(v_opts);
  if n_valid <> cardinality(v_opts) then raise exception 'That option is not part of this poll.'; end if;

  if not p.allow_change and exists (select 1 from poll_votes where poll_id = p_poll and membership_id = v_member) then
    raise exception 'Votes on this poll cannot be changed.';
  end if;

  delete from poll_votes where poll_id = p_poll and membership_id = v_member;
  insert into poll_votes (poll_id, option_id, membership_id)
  select p_poll, o, v_member from unnest(v_opts) as o;
end $$;

revoke all on function public.cast_poll_vote(uuid, uuid[]) from public, anon;
grant execute on function public.cast_poll_vote(uuid, uuid[]) to authenticated;

-- Votes are written only through cast_poll_vote().
drop policy if exists poll_votes_insert on poll_votes;
drop policy if exists poll_votes_delete on poll_votes;
