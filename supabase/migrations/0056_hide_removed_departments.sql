-- Removed (archived) departments no longer appear when joining a set.

create or replace function public.invite_departments(p_token text)
returns table (id uuid, name text, required boolean)
language sql stable security definer set search_path = public, app as $$
  select d.id, d.name, s.department_required
    from invites i
    join sets s on s.id = i.set_id
    join set_departments d on d.set_id = s.id
   where (i.token = p_token or i.code = upper(p_token))
     and i.revoked_at is null
     and s.departments_enabled
     and d.archived_at is null
     and d.is_visible_to_set
     and d.join_policy in ('open', 'request')
   order by d.name;
$$;

create or replace function public.set_join_departments(p_set uuid)
returns table (id uuid, name text, required boolean)
language sql stable security definer set search_path = public, app as $$
  select d.id, d.name, s.department_required
    from sets s
    join set_departments d on d.set_id = s.id
   where s.id = p_set
     and (s.discoverable or app.is_set_member(s.id))
     and s.departments_enabled
     and d.archived_at is null
     and d.is_visible_to_set
     and d.join_policy in ('open', 'request')
   order by d.name;
$$;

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
