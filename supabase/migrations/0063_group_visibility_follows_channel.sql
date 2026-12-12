-- Changing a group between open and private changes its linked channel too.
create or replace function app.on_group_visibility_change()
returns trigger language plpgsql security definer set search_path = public, app as $$
begin
  if new.channel_id is not null and new.visibility is distinct from old.visibility then
    update channels
       set visibility = case when new.visibility = 'private' then 'private' else 'public' end::channel_visibility
     where id = new.channel_id;
  end if;
  return null;
end $$;

drop trigger if exists trg_group_visibility_change on groups;
create trigger trg_group_visibility_change
  after update of visibility on groups
  for each row execute function app.on_group_visibility_change();
