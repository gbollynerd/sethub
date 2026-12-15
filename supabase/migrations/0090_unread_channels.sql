-- 0090: which channels have unread messages, and how many, so the channel
-- list can mark them. Same rules as the Chat badge in my_attention(): joined,
-- not muted, visible to me, and only other people's messages since I last read.

create or replace function public.my_unread_channels(p_set uuid)
returns table (channel_id uuid, unread integer)
language sql stable security invoker
set search_path = public, app
as $$
  select c.id, least(count(ms.id), 99)::int
    from set_memberships me
    join channel_members cm on cm.membership_id = me.id
    join channels c on c.id = cm.channel_id and c.set_id = p_set and c.archived_at is null
    join messages ms on ms.channel_id = c.id and ms.deleted_at is null
                    and ms.author_id <> auth.uid()
                    and ms.created_at > coalesce(cm.last_read_at, cm.joined_at)
   where me.set_id = p_set and me.user_id = auth.uid() and me.status = 'active'
     and not coalesce(cm.is_muted, false)
     and app.can_view_channel(c.id, auth.uid())
   group by c.id;
$$;

revoke all on function public.my_unread_channels(uuid) from public, anon;
grant execute on function public.my_unread_channels(uuid) to authenticated;
