-- nominated_by references set_memberships(id), not auth.users: store the nominator's membership.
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
  values (p_position, v_target, nullif(trim(p_manifesto), ''), v_self,
          case when v_is_mgr then 'approved' else 'pending' end,
          case when v_is_mgr then auth.uid() else null end)
  returning id into v_id;
  return v_id;
exception when unique_violation then
  raise exception 'already a candidate for this position';
end $$;
