-- 0040 — Ownership transfer by the owner; safer group self-service
--
-- 1. transfer_set_ownership(set, membership): the current owner hands the set
--    to another active member. Recorded in set_ownership_transfers and the
--    audit log; the owner role moves with it.
-- 2. group_members: members may join or leave PUBLIC groups themselves, as
--    plain members only. Joining a private group, or giving yourself a role,
--    needs someone with groups.manage.

create or replace function public.transfer_set_ownership(p_set uuid, p_to_membership uuid)
returns void language plpgsql security definer set search_path = public, app as $$
declare v_from uuid; v_to uuid; v_owner_role uuid;
begin
  select owner_id into v_from from sets where id = p_set;
  if v_from is null or v_from <> auth.uid() then
    raise exception 'Only the current owner can transfer this set.';
  end if;
  select user_id into v_to from set_memberships
   where id = p_to_membership and set_id = p_set and status = 'active';
  if v_to is null then raise exception 'The new owner must be an active member of the set.'; end if;
  if v_to = v_from then raise exception 'You already own this set.'; end if;

  update sets set owner_id = v_to where id = p_set;
  insert into set_ownership_transfers (set_id, from_user, to_user, accepted_at, created_by)
  values (p_set, v_from, v_to, now(), v_from);

  select id into v_owner_role from set_roles where set_id = p_set and is_owner_role;
  if v_owner_role is not null then
    delete from member_roles mr using set_memberships m
     where mr.membership_id = m.id and m.set_id = p_set and m.user_id = v_from and mr.role_id = v_owner_role;
    insert into member_roles (membership_id, role_id, status, source)
    values (p_to_membership, v_owner_role, 'accepted', 'system')
    on conflict (membership_id, role_id) do update set status = 'accepted';
  end if;

  perform log_audit(p_set, 'set.ownership_transferred', 'set', p_set, null, 'Ownership transferred by the owner');
end $$;
revoke all on function public.transfer_set_ownership(uuid, uuid) from public, anon;
grant execute on function public.transfer_set_ownership(uuid, uuid) to authenticated;

create or replace function app.guard_group_member_self()
returns trigger language plpgsql security invoker set search_path = public, app as $$
declare g groups; is_self boolean;
begin
  if current_user <> 'authenticated' then return coalesce(new, old); end if;
  if tg_op = 'DELETE' then return old; end if;
  select * into g from groups where id = new.group_id;
  if app.has_perm(g.set_id, 'groups.manage', g.department_id) then return new; end if;
  is_self := exists (select 1 from set_memberships m where m.id = new.membership_id and m.user_id = auth.uid());
  if not is_self then raise exception 'You can only change your own group membership.'; end if;
  if new.role <> 'member' and (tg_op = 'INSERT' or new.role is distinct from old.role) then
    raise exception 'Only group managers can assign group roles.';
  end if;
  if tg_op = 'INSERT' and g.visibility <> 'public' then
    raise exception 'This group is private. Ask a group manager to add you.';
  end if;
  return new;
end $$;
drop trigger if exists trg_guard_group_member_self on group_members;
create trigger trg_guard_group_member_self
  before insert or update on group_members
  for each row execute function app.guard_group_member_self();
