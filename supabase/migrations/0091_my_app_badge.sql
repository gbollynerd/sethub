-- 0091: the home-screen icon badge for the signed-in person, same count push
-- uses (push_targets), so the open app can lower it after things are read.
create or replace function public.my_app_badge()
returns integer
language sql stable security definer
set search_path = public, app
as $$
  select coalesce((select badge from public.push_targets(array[auth.uid()]) limit 1),
    least(99,
      (select count(*) from notifications n where n.user_id = auth.uid() and n.read_at is null and n.archived_at is null)
    + (select count(*)
         from set_memberships sm
         join channel_members cm on cm.membership_id = sm.id
         join channels c on c.id = cm.channel_id and c.archived_at is null
         join messages m on m.channel_id = cm.channel_id
        where sm.user_id = auth.uid() and sm.status = 'active'
          and not cm.is_muted and cm.notify_level = 'all'
          and m.parent_id is null and m.deleted_at is null and m.kind <> 'system'
          and m.author_id is distinct from auth.uid()
          and not (sm.id = any (m.mentions)) and not m.mentions_everyone
          and m.created_at > coalesce(cm.last_read_at, cm.joined_at)))::int)
$$;
revoke all on function public.my_app_badge() from public, anon;
grant execute on function public.my_app_badge() to authenticated;
