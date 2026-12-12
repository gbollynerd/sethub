-- Committee (group) membership drives its linked channel.
--  * Active committee members are channel members; chair, secretary and admin
--    are channel moderators. Leaving or being removed takes you out.
--  * People are told when someone adds them to a committee, or to a private
--    channel that isn't linked to a committee.
--  * Nobody adds or removes other people on a linked channel directly: the
--    committee is the one place to manage them.
--  * Catch-up: existing active committee members are added to their channel
--    (add-only; nobody is removed, nobody is notified).

-- 1. Bring one person's channel membership in line with their committee row.
create or replace function app.sync_group_channel_member(p_group uuid, p_membership uuid)
returns void language plpgsql security definer set search_path = public, app as $$
declare v_channel uuid; v_role text; v_status text;
begin
  select channel_id into v_channel from groups where id = p_group;
  if v_channel is null then return; end if;

  select role, status into v_role, v_status
    from group_members where group_id = p_group and membership_id = p_membership;

  if v_status = 'active' then
    insert into channel_members (channel_id, membership_id, role)
    values (v_channel, p_membership,
            case when v_role in ('chair', 'secretary', 'admin') then 'moderator' else 'member' end)
    on conflict (channel_id, membership_id) do update
      set role = case when channel_members.role = 'owner' then 'owner' else excluded.role end;
  else
    delete from channel_members where channel_id = v_channel and membership_id = p_membership;
  end if;
end $$;

-- 2. Keep in sync on every committee change; tell people they were added.
create or replace function app.on_group_member_sync()
returns trigger language plpgsql security definer set search_path = public, app as $$
declare g groups; v_user uuid; v_actor text;
begin
  if tg_op = 'DELETE' then
    perform app.sync_group_channel_member(old.group_id, old.membership_id);
    return null;
  end if;

  perform app.sync_group_channel_member(new.group_id, new.membership_id);
  if tg_op = 'UPDATE' and old.membership_id is distinct from new.membership_id then
    perform app.sync_group_channel_member(old.group_id, old.membership_id);
  end if;

  -- Newly active, and someone else did it.
  if new.status = 'active' and (tg_op = 'INSERT' or old.status is distinct from 'active') then
    select user_id into v_user from set_memberships where id = new.membership_id;
    if auth.uid() is not null and v_user is distinct from auth.uid() then
      select * into g from groups where id = new.group_id;
      select coalesce(display_name, 'An admin') into v_actor from profiles where id = auth.uid();
      perform app.notify_user(
        v_user, g.set_id, g.department_id, 'group.added',
        'You''ve been added to ' || left(g.name, 80),
        v_actor || ' added you to ' || left(g.name, 80) || '.'
          || case when g.channel_id is not null then ' Its channel is now in your Chat.' else '' end,
        '/s/' || g.set_id::text || '/community/groups/' || g.id::text,
        'user-plus', 'normal', auth.uid(), 'group_members', new.id, null);
    end if;
  end if;
  return null;
exception when others then
  -- Never let a notification problem undo a committee change; the channel
  -- sync itself is re-raised so a failed sync is visible.
  if sqlstate like 'P0%' then raise; end if;
  raise warning 'on_group_member_sync: %', sqlerrm;
  return null;
end $$;

drop trigger if exists trg_group_member_sync on group_members;
create trigger trg_group_member_sync
  after insert or update or delete on group_members
  for each row execute function app.on_group_member_sync();

-- 3. A committee linked to a channel later (or relinked) brings its members.
create or replace function app.on_group_channel_linked()
returns trigger language plpgsql security definer set search_path = public, app as $$
declare r record;
begin
  if new.channel_id is not null and new.channel_id is distinct from old.channel_id then
    for r in select membership_id from group_members where group_id = new.id and status = 'active' loop
      perform app.sync_group_channel_member(new.id, r.membership_id);
    end loop;
  end if;
  return null;
end $$;

drop trigger if exists trg_group_channel_linked on groups;
create trigger trg_group_channel_linked
  after update of channel_id on groups
  for each row execute function app.on_group_channel_linked();

-- 4. Linked channels: members come from the committee only.
--    Runs only for app users (the sync above runs as the definer, so it passes).
--    People can still change their own row (leave, mute, read position).
create or replace function app.guard_linked_channel_member()
returns trigger language plpgsql set search_path = public, app as $$
declare v_channel uuid := coalesce(new.channel_id, old.channel_id);
        v_membership uuid := coalesce(new.membership_id, old.membership_id);
        v_group text;
begin
  if current_user <> 'authenticated' then
    return coalesce(new, old);
  end if;
  select g.name into v_group from channels c join groups g on g.id = c.group_id where c.id = v_channel;
  if v_group is null then
    return coalesce(new, old);
  end if;
  if exists (select 1 from set_memberships m where m.id = v_membership and m.user_id = auth.uid())
     and (tg_op <> 'UPDATE' or new.role is not distinct from old.role) then
    return coalesce(new, old);
  end if;
  raise exception 'Members of this channel come from %. Add or remove people there.', v_group
    using errcode = 'P0001';
end $$;

drop trigger if exists trg_guard_linked_channel_member on channel_members;
create trigger trg_guard_linked_channel_member
  before insert or update or delete on channel_members
  for each row execute function app.guard_linked_channel_member();

-- 5. Tell people when someone adds them to an ordinary private channel.
create or replace function app.on_channel_member_added()
returns trigger language plpgsql security definer set search_path = public, app as $$
declare c channels; v_user uuid; v_actor text;
begin
  select * into c from channels where id = new.channel_id;
  if c.group_id is not null or c.visibility <> 'private' or auth.uid() is null then
    return null;
  end if;
  select user_id into v_user from set_memberships where id = new.membership_id;
  if v_user is null or v_user = auth.uid() then
    return null;
  end if;
  select coalesce(display_name, 'An admin') into v_actor from profiles where id = auth.uid();
  perform app.notify_user(
    v_user, c.set_id, c.department_id, 'channel.added',
    'You''ve been added to #' || left(c.name, 60),
    v_actor || ' added you to the private channel #' || left(c.name, 60) || '.',
    '/s/' || c.set_id::text || '/chat/' || c.id::text,
    'hash', 'normal', auth.uid(), 'channel_members', new.id, null);
  return null;
exception when others then
  raise warning 'on_channel_member_added: %', sqlerrm;
  return null;
end $$;

drop trigger if exists trg_channel_member_added on channel_members;
create trigger trg_channel_member_added
  after insert on channel_members
  for each row execute function app.on_channel_member_added();

-- 6. Catch-up for committees that already have a channel (add-only, silent:
--    auth.uid() is null here, so no notifications are sent).
insert into channel_members (channel_id, membership_id, role)
select g.channel_id, gm.membership_id,
       case when gm.role in ('chair', 'secretary', 'admin') then 'moderator' else 'member' end
  from group_members gm
  join groups g on g.id = gm.group_id
 where g.channel_id is not null and gm.status = 'active'
on conflict (channel_id, membership_id) do update
  set role = case when channel_members.role = 'owner' then 'owner' else excluded.role end;
