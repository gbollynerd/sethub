-- SetHub admins act on sets they haven't joined (verify, transfer, decline a
-- deletion). Let their actions be written to the set's audit log.
create or replace function public.log_audit(p_set uuid, p_action text, p_entity_type text default null,
  p_entity_id uuid default null, p_label text default null, p_summary text default null,
  p_dept uuid default null, p_before jsonb default null, p_after jsonb default null)
returns bigint language plpgsql security definer set search_path = public, app as $$
declare v_id bigint; v_name text;
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  if p_set is not null and not (app.is_set_member(p_set) or app.is_set_owner(p_set) or app.is_platform_admin()) then
    raise exception 'You are not a member of this set.';
  end if;
  select display_name into v_name from profiles where id = auth.uid();
  insert into audit_log (set_id, department_id, actor_id, actor_name, action, entity_type,
                         entity_id, entity_label, summary, before_data, after_data)
  values (p_set, p_dept, auth.uid(), v_name, left(p_action, 80), left(p_entity_type, 60), p_entity_id,
          left(p_label, 200), left(p_summary, 1000), p_before, p_after)
  returning id into v_id;
  return v_id;
end $$;
