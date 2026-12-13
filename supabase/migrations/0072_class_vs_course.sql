-- ============================================================================
-- SetHub — 0072 CLASS vs COURSE
-- The invite screen asked every new member for a "course" and saved it there,
-- even for secondary schools, which use a class (SS3 Science A) instead. Their
-- profile page then showed an empty class field.
-- * join_options now says whether the school uses courses (has departments:
--   universities, polytechnics) or classes, so the invite screen asks the right
--   question and saves it in the right field.
-- * Answers already saved as a course at schools without courses move to class.
-- ============================================================================
create or replace function public.join_options(p_token text default null, p_set uuid default null)
returns jsonb language sql stable security definer set search_path = public, app as $$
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
$$;

update set_memberships sm
   set class_arm = sm.course, course = null
  from sets s join institutions inst on inst.id = s.institution_id
 where sm.set_id = s.id
   and not inst.has_departments
   and sm.course is not null
   and sm.class_arm is null;
