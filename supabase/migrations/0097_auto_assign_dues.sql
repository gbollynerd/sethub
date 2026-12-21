-- Dues follow the members.
--
-- Until now a due was assigned only to the members who were active on the day
-- it was created, so anyone who joined later never appeared on it (Mayflower
-- '08: 21 members, both dues showing 9). From here on:
--
--   * a member who becomes active is added to every open set-wide due;
--   * a member who joins a department (primary or extra) is added to that
--     department's open dues;
--   * a member who joins a group is added to that group's open dues.
--
-- Custom and EXCO-only dues stay as the admin chose them. Closed, published or
-- cancelled dues are never touched. Assignments are idempotent
-- (unique dues_id + membership_id), and the existing notify trigger tells each
-- member what they now owe.

create or replace function app.assign_open_dues(p_membership uuid)
returns int language plpgsql security definer set search_path = public, app, extensions as $$
declare n int;
begin
  insert into dues_assignments (dues_id, membership_id, amount_due, due_date)
  select d.id, m.id, d.amount, d.due_date
    from set_memberships m
    join dues d on d.set_id = m.set_id
   where m.id = p_membership
     and m.status = 'active'
     and d.status = 'open'
     and (
          (d.applies_to = 'all' and d.department_id is null)
       or ((d.applies_to = 'department' or (d.applies_to = 'all' and d.department_id is not null))
           and (m.department_id = d.department_id
                or exists (select 1 from department_memberships dm
                            where dm.membership_id = m.id
                              and dm.department_id = d.department_id
                              and dm.status = 'active')))
       or (d.applies_to = 'group'
           and exists (select 1 from group_members gm
                        where gm.membership_id = m.id
                          and gm.group_id = d.applies_group_id
                          and gm.status = 'active'))
     )
  on conflict (dues_id, membership_id) do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

-- Membership becomes active (approved, or joined an open set), or moves department.
create or replace function app.trg_member_assign_dues()
returns trigger language plpgsql security definer set search_path = public, app, extensions as $$
begin
  if new.status = 'active' and (
       tg_op = 'INSERT'
       or old.status is distinct from new.status
       or old.department_id is distinct from new.department_id) then
    perform app.assign_open_dues(new.id);
  end if;
  return null;
end $$;

drop trigger if exists trg_member_assign_dues on set_memberships;
create trigger trg_member_assign_dues
  after insert or update of status, department_id on set_memberships
  for each row execute function app.trg_member_assign_dues();

-- Joined an extra department or a group.
create or replace function app.trg_join_assign_dues()
returns trigger language plpgsql security definer set search_path = public, app, extensions as $$
begin
  if new.status = 'active' and (tg_op = 'INSERT' or old.status is distinct from new.status) then
    perform app.assign_open_dues(new.membership_id);
  end if;
  return null;
end $$;

drop trigger if exists trg_dept_join_assign_dues on department_memberships;
create trigger trg_dept_join_assign_dues
  after insert or update of status on department_memberships
  for each row execute function app.trg_join_assign_dues();

drop trigger if exists trg_group_join_assign_dues on group_members;
create trigger trg_group_join_assign_dues
  after insert or update of status on group_members
  for each row execute function app.trg_join_assign_dues();

-- assign_dues (the admin "add members who joined since" action) now uses the
-- same rules, including members whose primary department is the due's.
create or replace function assign_dues(p_dues_id uuid)
returns int language plpgsql security definer set search_path = public, app, extensions as $$
declare d dues; n int;
begin
  select * into d from dues where id = p_dues_id;
  if not found then raise exception 'dues not found'; end if;
  if not app.has_perm(d.set_id, 'finance.dues_manage', d.department_id) then
    raise exception 'you do not have permission to assign dues';
  end if;
  if d.applies_to in ('custom', 'exco') then return 0; end if;

  insert into dues_assignments (dues_id, membership_id, amount_due, due_date)
  select d.id, m.id, d.amount, d.due_date
    from set_memberships m
   where m.set_id = d.set_id and m.status = 'active'
     and (
          (d.applies_to = 'all' and d.department_id is null)
       or ((d.applies_to = 'department' or (d.applies_to = 'all' and d.department_id is not null))
           and (m.department_id = d.department_id
                or exists (select 1 from department_memberships dm
                            where dm.membership_id = m.id
                              and dm.department_id = d.department_id
                              and dm.status = 'active')))
       or (d.applies_to = 'group'
           and exists (select 1 from group_members gm
                        where gm.membership_id = m.id
                          and gm.group_id = d.applies_group_id
                          and gm.status = 'active'))
     )
  on conflict (dues_id, membership_id) do nothing;

  get diagnostics n = row_count;
  if n > 0 then
    perform log_audit(d.set_id, 'finance.dues_assigned', 'dues', d.id, d.title,
                      n || ' members assigned', d.department_id);
  end if;
  return n;
end $$;

-- Backfill: everyone active today gets the open dues they should already have.
do $$
declare r record;
begin
  for r in select id from set_memberships where status = 'active' loop
    perform app.assign_open_dues(r.id);
  end loop;
end $$;
