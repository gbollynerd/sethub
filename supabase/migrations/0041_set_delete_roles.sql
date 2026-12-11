-- 0041 — Let a set be deleted
--
-- guard_set_roles refused to delete the Owner and Member roles, which also
-- blocked the ON DELETE CASCADE from sets: no set could ever be deleted.
-- The roles stay protected on their own; when the parent set is already gone
-- (i.e. the set itself is being deleted), they go with it.

create or replace function app.guard_set_roles()
returns trigger
language plpgsql security definer set search_path = public, app as $function$
declare v_bad text;
begin
  if tg_op = 'DELETE' then
    if not exists (select 1 from sets where id = old.set_id) then
      return old;   -- the set is being deleted
    end if;
    if old.is_owner_role then raise exception 'The Owner role cannot be deleted.'; end if;
    if old.key = 'member' and old.department_id is null then
      raise exception 'The Member role cannot be deleted. Every member needs it.';
    end if;
    return old;
  end if;

  if tg_op = 'UPDATE' and old.is_owner_role then
    if new.permissions is distinct from old.permissions or new.is_owner_role is distinct from old.is_owner_role
       or new.key is distinct from old.key then
      raise exception 'The Owner role always has every permission and cannot be changed.';
    end if;
  end if;
  if tg_op = 'UPDATE' and old.key = 'member' and new.key is distinct from old.key then
    raise exception 'The Member role key cannot be changed.';
  end if;
  if tg_op = 'INSERT' and new.is_owner_role and exists (
       select 1 from set_roles where set_id = new.set_id and is_owner_role) then
    raise exception 'Only one Owner role is allowed.';
  end if;
  if tg_op = 'UPDATE' and new.is_owner_role and not old.is_owner_role then
    raise exception 'Only one Owner role is allowed.';
  end if;

  select string_agg(p, ', ') into v_bad
    from unnest(new.permissions) p where not exists (select 1 from permissions where key = p);
  if v_bad is not null then raise exception 'Unknown permission(s): %', v_bad; end if;

  new.updated_at := now();
  return new;
end $function$;
