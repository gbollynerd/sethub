-- People directory at scale: search, filter, sort, letter-jump and paging run
-- in the database and return one page of membership ids, instead of the app
-- pulling every member (it used to stop at 5,000).

create index if not exists profiles_display_name_trgm
  on public.profiles using gin (coalesce(display_name, '') gin_trgm_ops);
create index if not exists profiles_profession_trgm
  on public.profiles using gin (coalesce(profession, '') gin_trgm_ops);
create index if not exists memberships_nickname_course_trgm
  on public.set_memberships using gin ((coalesce(nickname, '') || ' ' || coalesce(course, '') || ' ' || coalesce(class_arm, '')) gin_trgm_ops);
create index if not exists memberships_set_active_joined
  on public.set_memberships (set_id, joined_at desc) where status = 'active';

-- One row per active member the viewer may see, with the values the
-- directory filters and sorts on. Student numbers appear only where the
-- viewer is allowed to see them (same rule as member_student_ids).
create or replace function app.people_base(p_set uuid)
returns table (
  membership_id uuid, user_id uuid, first_key text, last_key text, display_name text,
  student_id text, class_key text, house_id uuid, house_name text, hostel_id uuid, hostel_name text,
  department_id uuid, department_name text, joined_at timestamptz, was_prefect boolean,
  employment text, city text, profession text, nickname text
)
language sql stable security definer set search_path = public, app as $$
  with me as (select app.has_perm(p_set, 'members.view_student_id') as see_ids)
  select m.id, m.user_id,
         nullif(lower(coalesce(nullif(trim(p.first_name), ''), split_part(trim(coalesce(p.display_name, '')), ' ', 1))), ''),
         nullif(lower(coalesce(nullif(trim(p.last_name), ''),
           case when trim(coalesce(p.display_name, '')) like '% %'
                then regexp_replace(trim(p.display_name), '^.*\s', '') end)), ''),
         p.display_name,
         case when m.user_id = auth.uid() or m.student_id_visible or (select see_ids from me) then m.student_id end,
         nullif(lower(coalesce(m.course, m.class_arm, '')), ''),
         m.house_id, h.name, m.hostel_id, hs.name, m.department_id, d.name,
         m.joined_at, coalesce(m.was_prefect, false), p.employment::text,
         nullif(trim(p.city), ''), p.profession, m.nickname
    from set_memberships m
    join profiles p on p.id = m.user_id
    left join institution_houses h on h.id = m.house_id
    left join institution_hostels hs on hs.id = m.hostel_id
    left join set_departments d on d.id = m.department_id
   where m.set_id = p_set and m.status = 'active' and app.is_set_member(p_set);
$$;

create or replace function public.people_directory(
  p_set uuid,
  p_q text default null,
  p_department text default null,
  p_house text default null,
  p_hostel text default null,
  p_prefect boolean default null,
  p_employment text default null,
  p_city text default null,
  p_profession text default null,
  p_letter text default null,
  p_sort text default 'first_name',
  p_dir text default 'asc',
  p_limit int default 24,
  p_offset int default 0
) returns table (membership_id uuid, student_id text, total bigint)
language sql stable security definer set search_path = public, app as $$
  with base as (
    select b.*,
           case p_sort
             when 'last_name' then b.last_key
             when 'student_id' then lower(b.student_id)
             when 'class' then b.class_key
             when 'house' then lower(b.house_name)
             when 'hostel' then lower(b.hostel_name)
             when 'department' then lower(b.department_name)
             when 'recent' then null
             else b.first_key
           end as sort_key,
           case when p_sort = 'last_name' then b.last_key else b.first_key end as letter_key
      from app.people_base(p_set) b
  ), hits as (
    select * from base b
     where (coalesce(trim(p_q), '') = ''
            or b.display_name ilike '%' || trim(p_q) || '%'
            or (b.first_key || ' ' || coalesce(b.last_key, '')) ilike '%' || trim(p_q) || '%'
            or b.nickname ilike '%' || trim(p_q) || '%'
            or b.class_key ilike '%' || trim(p_q) || '%'
            or b.profession ilike '%' || trim(p_q) || '%'
            or b.student_id ilike '%' || trim(p_q) || '%')
       and (p_department is null or lower(b.department_name) = lower(p_department))
       and (p_house is null or lower(b.house_name) = lower(p_house))
       and (p_hostel is null or lower(b.hostel_name) = lower(p_hostel))
       and (p_prefect is null or b.was_prefect = p_prefect)
       and (p_employment is null or b.employment = p_employment)
       and (p_city is null or lower(b.city) = lower(p_city))
       and (p_profession is null or b.profession ilike '%' || p_profession || '%')
       and (p_letter is null
            or (p_letter = '#' and (b.letter_key is null or b.letter_key !~ '^[a-z]'))
            or upper(left(b.letter_key, 1)) = upper(p_letter))
  )
  select h.membership_id, h.student_id, count(*) over ()
    from hits h
   order by
     case when p_sort = 'recent' and p_dir = 'asc' then h.joined_at end desc nulls last,
     case when p_sort = 'recent' and p_dir = 'desc' then h.joined_at end asc nulls last,
     (h.sort_key is null),
     case when p_dir = 'desc' then null else h.sort_key end asc,
     case when p_dir = 'desc' then h.sort_key end desc,
     h.first_key nulls last, h.membership_id
   limit least(greatest(p_limit, 1), 480) offset greatest(p_offset, 0);
$$;

-- Which first letters exist, for the A–Z jump (same filters, minus the letter).
create or replace function public.people_letters(
  p_set uuid, p_by text default 'first_name', p_q text default null,
  p_department text default null, p_house text default null, p_hostel text default null,
  p_prefect boolean default null, p_employment text default null, p_city text default null,
  p_profession text default null
) returns table (letter text, n bigint)
language sql stable security definer set search_path = public, app as $$
  select case when k ~ '^[a-z]' then upper(left(k, 1)) else '#' end, count(*)
    from (
      select case when p_by = 'last_name' then b.last_key else b.first_key end as k
        from app.people_base(p_set) b
       where (coalesce(trim(p_q), '') = ''
              or b.display_name ilike '%' || trim(p_q) || '%'
              or b.nickname ilike '%' || trim(p_q) || '%'
              or b.class_key ilike '%' || trim(p_q) || '%'
              or b.profession ilike '%' || trim(p_q) || '%'
              or b.student_id ilike '%' || trim(p_q) || '%')
         and (p_department is null or lower(b.department_name) = lower(p_department))
         and (p_house is null or lower(b.house_name) = lower(p_house))
         and (p_hostel is null or lower(b.hostel_name) = lower(p_hostel))
         and (p_prefect is null or b.was_prefect = p_prefect)
         and (p_employment is null or b.employment = p_employment)
         and (p_city is null or lower(b.city) = lower(p_city))
         and (p_profession is null or b.profession ilike '%' || p_profession || '%')
    ) s
   group by 1 order by 1;
$$;

-- Values to offer in the filter builder: departments, houses, hostels and
-- cities that actually occur among active members.
create or replace function public.people_facets(p_set uuid)
returns table (kind text, value text, n bigint)
language sql stable security definer set search_path = public, app as $$
  select 'department', department_name, count(*) from app.people_base(p_set) where department_name is not null group by 2
  union all
  select 'house', house_name, count(*) from app.people_base(p_set) where house_name is not null group by 2
  union all
  select 'hostel', hostel_name, count(*) from app.people_base(p_set) where hostel_name is not null group by 2
  union all
  select 'city', initcap(lower(city)), count(*) from app.people_base(p_set) where city is not null group by 2
  union all
  select 'employment', employment, count(*) from app.people_base(p_set) where employment is not null group by 2;
$$;

-- "People near you": members who share the viewer's house, hostel,
-- department or course, closest ties first.
create or replace function public.people_near_me(p_set uuid, p_limit int default 12)
returns table (membership_id uuid, reason text)
language sql stable security definer set search_path = public, app as $$
  with me as (
    select m.id, m.house_id, m.hostel_id, m.department_id,
           nullif(lower(coalesce(m.course, m.class_arm, '')), '') as class_key
      from set_memberships m
     where m.set_id = p_set and m.user_id = auth.uid() and m.status = 'active'
  )
  select b.membership_id,
         case
           when b.house_id is not null and b.house_id = me.house_id then coalesce(b.house_name, 'Same house')
           when b.hostel_id is not null and b.hostel_id = me.hostel_id then coalesce(b.hostel_name, 'Same hostel')
           when b.department_id is not null and b.department_id = me.department_id then coalesce(b.department_name, 'Same department')
           else 'Same ' || case when b.class_key is not null then 'class' else 'set' end
         end
    from app.people_base(p_set) b, me
   where b.membership_id <> me.id
     and ((b.house_id is not null and b.house_id = me.house_id)
       or (b.hostel_id is not null and b.hostel_id = me.hostel_id)
       or (b.department_id is not null and b.department_id = me.department_id)
       or (b.class_key is not null and b.class_key = me.class_key))
   order by
     (coalesce((b.house_id = me.house_id)::int, 0) + coalesce((b.hostel_id = me.hostel_id)::int, 0)
       + coalesce((b.department_id = me.department_id)::int, 0) + coalesce((b.class_key = me.class_key)::int, 0)) desc,
     b.joined_at desc
   limit least(greatest(p_limit, 1), 24);
$$;

revoke all on function app.people_base(uuid) from public, anon;
revoke all on function public.people_directory(uuid, text, text, text, text, boolean, text, text, text, text, text, text, int, int) from public, anon;
grant execute on function public.people_directory(uuid, text, text, text, text, boolean, text, text, text, text, text, text, int, int) to authenticated;
revoke all on function public.people_letters(uuid, text, text, text, text, text, boolean, text, text, text) from public, anon;
grant execute on function public.people_letters(uuid, text, text, text, text, text, boolean, text, text, text) to authenticated;
revoke all on function public.people_facets(uuid) from public, anon;
grant execute on function public.people_facets(uuid) to authenticated;
revoke all on function public.people_near_me(uuid, int) from public, anon;
grant execute on function public.people_near_me(uuid, int) to authenticated;
