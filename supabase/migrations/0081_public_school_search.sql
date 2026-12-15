-- 0081: "Find your school" on the public home page.
--
-- Signed-out visitors can search the school directory by name. Only public
-- facts about a school come back (name, short name, type, city, state); never
-- sets, members or anything inside a set. At most 8 results, and the query must
-- be at least 2 characters, so the directory can't be dumped in one call.

create or replace function public.search_schools(p_q text)
returns table (id uuid, name text, short_name text, type text, city text, state text)
language sql stable security definer
set search_path = ''
as $$
  select i.id, i.name::text, i.short_name::text, i.type::text, i.city::text, i.state::text
  from public.institutions i
  where i.is_active
    and length(trim(coalesce(p_q, ''))) >= 2
    and (i.name ilike '%' || trim(p_q) || '%' or i.short_name ilike '%' || trim(p_q) || '%')
  order by (i.name ilike trim(p_q) || '%') desc, i.name
  limit 8;
$$;

revoke all on function public.search_schools(text) from public;
grant execute on function public.search_schools(text) to anon, authenticated;
