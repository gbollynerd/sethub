-- Members can leave a department they joined (or cancel a pending request).
-- Undoes what join_department does: the department membership, its roles
-- (member, and any admin role in that department), its channels and its
-- groups. If it was your main department, another of your departments
-- becomes the main one, or none. Sets that require a department keep you in
-- at least one.

create or replace function public.leave_department(p_department_id uuid)
returns text language plpgsql security definer set search_path = public, app as $$
declare d set_departments; s sets; v_membership uuid; dm department_memberships; v_next uuid; r record;
begin
  if auth.uid() is null then raise exception 'authentication required'; end if;
  select * into d from set_departments where id = p_department_id;
  if not found then raise exception 'Department not found.'; end if;
  select * into s from sets where id = d.set_id;
  v_membership := app.membership_id(d.set_id);
  if v_membership is null then raise exception 'Only members of this set can do that.'; end if;

  select * into dm from department_memberships where department_id = d.id and membership_id = v_membership;
  if not found then return 'not_member'; end if;

  select dm2.department_id into v_next
    from department_memberships dm2
    join set_departments d2 on d2.id = dm2.department_id and d2.archived_at is null
   where dm2.membership_id = v_membership and dm2.department_id <> d.id and dm2.status = 'active'
   order by dm2.joined_at nulls last
   limit 1;

  if s.department_required and dm.status = 'active' and v_next is null then
    raise exception '% requires everyone to be in a department. Join another department first, then leave %.', s.name, d.name;
  end if;

  perform set_config('app.membership_rpc', 'on', true);

  -- Groups in this department (each removal also takes you out of its channel).
  for r in select gm.id from group_members gm join groups g on g.id = gm.group_id
            where g.department_id = d.id and gm.membership_id = v_membership loop
    delete from group_members where id = r.id;
  end loop;

  -- The department's own channels.
  delete from channel_members cm using channels c
   where c.id = cm.channel_id and c.department_id = d.id and c.group_id is null
     and cm.membership_id = v_membership;

  -- Roles scoped to this department (member, admin, ...).
  delete from member_roles mr using set_roles sr
   where sr.id = mr.role_id and sr.department_id = d.id and mr.membership_id = v_membership;

  delete from department_memberships where id = dm.id;

  -- Main department moves to another one you're in, or none.
  if (select department_id from set_memberships where id = v_membership) = d.id then
    if v_next is not null then
      update department_memberships set is_primary = true
       where membership_id = v_membership and department_id = v_next;
    else
      update set_memberships set department_id = null where id = v_membership;
    end if;
  end if;

  begin
    perform log_audit(d.set_id, 'department.leave', 'set_department', d.id, d.name,
      case when dm.status = 'active' then 'Left the department' else 'Cancelled a join request' end);
  exception when others then null;
  end;

  return case when dm.status = 'active' then 'left' else 'cancelled' end;
end $$;

grant execute on function public.leave_department(uuid) to authenticated;
