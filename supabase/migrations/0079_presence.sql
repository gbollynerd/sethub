-- 0079: who is online right now, for the green dot on People cards.
--
-- While someone has SetHub open and visible, the app pings touch_presence()
-- about once a minute. Only the time of the last ping is kept, one row per
-- person. Nobody can read the table directly; set_online_members() tells a
-- set's members which of their classmates pinged in the last two minutes.

create table if not exists public.user_presence (
  user_id uuid primary key references auth.users(id) on delete cascade,
  last_seen_at timestamptz not null default now()
);

alter table public.user_presence enable row level security;
-- No policies: reads and writes go through the functions below only.
revoke all on public.user_presence from anon, authenticated;

create or replace function public.touch_presence()
returns void
language sql volatile security definer set search_path = public as $$
  insert into user_presence (user_id, last_seen_at)
  select auth.uid(), now()
   where auth.uid() is not null
  on conflict (user_id) do update
     set last_seen_at = excluded.last_seen_at
   where user_presence.last_seen_at < now() - interval '30 seconds';
$$;

create or replace function public.set_online_members(p_set uuid)
returns setof uuid
language sql stable security definer set search_path = public, app as $$
  select m.id
    from set_memberships m
    join user_presence p on p.user_id = m.user_id
   where m.set_id = p_set
     and m.status = 'active'
     and p.last_seen_at > now() - interval '2 minutes'
     and app.is_set_member(p_set);
$$;

revoke all on function public.touch_presence() from public, anon;
revoke all on function public.set_online_members(uuid) from public, anon;
grant execute on function public.touch_presence() to authenticated;
grant execute on function public.set_online_members(uuid) to authenticated;
