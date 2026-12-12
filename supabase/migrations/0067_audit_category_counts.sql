-- Counts per audit category for the audit page's filter chips, respecting the
-- same search and date range as the list. Only for people who can view the log.
create or replace function public.audit_category_counts(
  p_set uuid, p_q text default null, p_from timestamptz default null, p_to timestamptz default null
) returns table (category text, total bigint)
language plpgsql stable security definer set search_path = public, app as $$
begin
  if not (app.is_set_owner(p_set) or app.has_perm(p_set, 'audit.view') or app.is_platform_admin()) then
    return;
  end if;
  return query
    select split_part(a.action, '.', 1) as category, count(*)::bigint
      from audit_log a
     where a.set_id = p_set
       and (p_from is null or a.created_at >= p_from)
       and (p_to is null or a.created_at < p_to)
       and (p_q is null or p_q = '' or a.action ilike '%' || p_q || '%' or a.entity_label ilike '%' || p_q || '%'
            or a.summary ilike '%' || p_q || '%' or a.actor_name ilike '%' || p_q || '%')
     group by 1;
end $$;
grant execute on function public.audit_category_counts(uuid, text, timestamptz, timestamptz) to authenticated;
