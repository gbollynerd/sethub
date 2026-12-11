-- 0046: members change their own department from "My profile in this set".
--
-- set_my_department(set, department) makes the chosen department the
-- member's primary one, following that department's join setting:
--   * already in it (active or pending): it just becomes primary;
--   * open: they're added straight in; request: they're added as pending;
--   * invite-only / closed / hidden / archived: refused.
-- Earlier departments are kept (people can sit in more than one) but stop
-- being primary. Passing null clears the department unless the set
-- requires one. Returns the new department membership status, or 'none'.

create or replace function public.set_my_department(p_set uuid, p_department uuid)
returns text language plpgsql security definer set search_path = public, app as $$
declare
  s sets;
  d set_departments;
  v_membership uuid;
  dm department_memberships;
  v_status text;
begin
  if auth.uid() is null then raise exception 'authentication required'; end if;
  select * into s from sets where id = p_set;
  if not found then raise exception 'Set not found.'; end if;
  if not s.departments_enabled then raise exception 'This set does not use departments.'; end if;

  v_membership := app.membership_id(p_set);
  if v_membership is null then raise exception 'Only active members can change their department.'; end if;

  perform set_config('app.membership_rpc', 'on', true);

  if p_department is null then
    if s.department_required then raise exception 'Choose your department.'; end if;
    update department_memberships set is_primary = false where membership_id = v_membership;
    update set_memberships set department_id = null where id = v_membership;
    return 'none';
  end if;

  select * into d from set_departments
   where id = p_department and set_id = p_set and archived_at is null;
  if not found then raise exception 'Choose one of this set''s departments.'; end if;

  select * into dm from department_memberships
   where department_id = d.id and membership_id = v_membership;

  if found then
    if dm.status not in ('active', 'pending') then
      raise exception 'Ask a department admin to add you back to %.', d.name;
    end if;
    -- trg_primary_department clears the old primary and syncs set_memberships.
    update department_memberships set is_primary = true where id = dm.id;
    update set_memberships set department_id = d.id where id = v_membership and department_id is distinct from d.id;
    return dm.status::text;
  end if;

  if not d.is_visible_to_set or d.join_policy not in ('open', 'request') then
    raise exception '% is not accepting members.', d.name;
  end if;

  -- trg_member_department enrolls them (app.enroll_department) as primary.
  update set_memberships set department_id = d.id where id = v_membership;

  select status::text into v_status from department_memberships
   where department_id = d.id and membership_id = v_membership;
  return coalesce(v_status, 'none');
end $$;
revoke all on function public.set_my_department(uuid, uuid) from public, anon;
grant execute on function public.set_my_department(uuid, uuid) to authenticated;
