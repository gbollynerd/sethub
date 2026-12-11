-- 0038 — Student ID privacy
--
-- Until now set_memberships.student_id was readable by every member of a set
-- through the REST API (RLS is row-level, so the column came along with the
-- row). This migration:
--   1. hides the column from direct API reads (column-level grants);
--   2. adds a per-membership switch, student_id_visible (default off), that
--      only the member can change;
--   3. adds member_student_ids(set) — returns the student IDs the caller is
--      allowed to see: their own, those shared by the member, and all of them
--      for people with the members.view_student_id permission.
--
-- NOTE: because SELECT is now granted column by column, any column added to
-- set_memberships later must be granted explicitly (see the DO block below).

alter table public.set_memberships
  add column if not exists student_id_visible boolean not null default false;

-- 1. Column-level SELECT: everything except student_id.
revoke select on public.set_memberships from anon, authenticated;
do $$
declare cols text;
begin
  select string_agg(quote_ident(column_name), ', ' order by ordinal_position)
    into cols
    from information_schema.columns
   where table_schema = 'public' and table_name = 'set_memberships'
     and column_name <> 'student_id';
  execute format('grant select (%s) on public.set_memberships to authenticated', cols);
end $$;

-- 2. Only the member can change whether their student ID is shown.
create or replace function app.guard_student_id_visible()
returns trigger language plpgsql security invoker set search_path = public, app as $$
begin
  if current_user = 'authenticated'
     and new.student_id_visible is distinct from old.student_id_visible
     and auth.uid() is distinct from old.user_id then
    raise exception 'Only the member can choose whether their student ID is shown.';
  end if;
  return new;
end $$;
drop trigger if exists trg_guard_student_id_visible on public.set_memberships;
create trigger trg_guard_student_id_visible
  before update of student_id_visible on public.set_memberships
  for each row execute function app.guard_student_id_visible();

-- 3. Student IDs the caller may see in a set.
create or replace function public.member_student_ids(p_set uuid)
returns table (membership_id uuid, student_id text, visible boolean)
language sql stable security definer set search_path = public, app as $$
  select m.id, m.student_id, m.student_id_visible
    from set_memberships m
   where m.set_id = p_set
     and m.student_id is not null
     and app.is_set_member(p_set)
     and (
       m.user_id = auth.uid()
       or (m.student_id_visible and m.status = 'active')
       or app.has_perm(p_set, 'members.view_student_id')
     );
$$;
revoke all on function public.member_student_ids(uuid) from public, anon;
grant execute on function public.member_student_ids(uuid) to authenticated;
