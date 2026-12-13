-- 0078: "Your people" on the People page — classmates near you, plus the ones
-- you visit and interact with most.
--
-- Profile visits are recorded privately: each row belongs to the person who
-- visited, and only they can read it. Nobody can see who viewed their profile.

create table if not exists profile_views (
  viewer_membership_id uuid not null references set_memberships(id) on delete cascade,
  viewed_membership_id uuid not null references set_memberships(id) on delete cascade,
  set_id uuid not null references sets(id) on delete cascade,
  views int not null default 1,
  first_viewed_at timestamptz not null default now(),
  last_viewed_at timestamptz not null default now(),
  primary key (viewer_membership_id, viewed_membership_id)
);
create index if not exists profile_views_viewer_idx on profile_views (viewer_membership_id, last_viewed_at desc);

alter table profile_views enable row level security;
drop policy if exists profile_views_own on profile_views;
create policy profile_views_own on profile_views for select using (
  exists (select 1 from set_memberships m where m.id = profile_views.viewer_membership_id and m.user_id = auth.uid()));
-- No insert/update/delete policies: writes go through record_profile_view only.

create or replace function public.record_profile_view(p_membership uuid)
returns void
language plpgsql security definer
set search_path = public, app
as $$
declare v_set uuid; v_me uuid;
begin
  select set_id into v_set from set_memberships where id = p_membership and status = 'active';
  if v_set is null then return; end if;
  select id into v_me from set_memberships where set_id = v_set and user_id = auth.uid() and status = 'active';
  if v_me is null or v_me = p_membership then return; end if;
  insert into profile_views (viewer_membership_id, viewed_membership_id, set_id)
  values (v_me, p_membership, v_set)
  on conflict (viewer_membership_id, viewed_membership_id) do update
     set views = profile_views.views + 1, last_viewed_at = now()
   where profile_views.last_viewed_at < now() - interval '10 minutes'; -- a refresh isn't a new visit
end $$;
grant execute on function public.record_profile_view(uuid) to authenticated;

-- People for the "Your people" strip: the ones you interact with most first,
-- then classmates near you (same house, hostel, department or class).
create or replace function public.your_people(p_set uuid, p_limit int default 12)
returns table (membership_id uuid, reason text, kind text)
language sql stable security definer
set search_path = public, app
as $$
  with me as (
    select m.id, m.user_id from set_memberships m
     where m.set_id = p_set and m.user_id = auth.uid() and m.status = 'active'
  ),
  since as (select now() - interval '180 days' as t),
  signals as (
    -- profiles you visit
    select v.viewed_membership_id as other, 'visit' as how,
           least(v.views, 10) + case when v.last_viewed_at > now() - interval '7 days' then 3 else 0 end as pts
      from profile_views v, me, since
     where v.viewer_membership_id = me.id and v.last_viewed_at > since.t
    union all
    -- greeting cards, either way
    select case when g.sender_membership_id = me.id then g.recipient_membership_id else g.sender_membership_id end, 'card', 3
      from greeting_cards g, me, since
     where g.set_id = p_set and g.created_at > since.t
       and (g.sender_membership_id = me.id or g.recipient_membership_id = me.id)
    union all
    -- your reactions to their messages
    select msg.membership_id, 'chat', 1
      from message_reactions r join messages msg on msg.id = r.message_id, me, since
     where r.membership_id = me.id and msg.membership_id <> me.id and r.created_at > since.t
    union all
    -- their reactions to your messages
    select r.membership_id, 'chat', 1
      from message_reactions r join messages msg on msg.id = r.message_id, me, since
     where msg.membership_id = me.id and r.membership_id <> me.id and r.created_at > since.t
    union all
    -- replies between you, either way
    select case when reply.membership_id = me.id then parent.membership_id else reply.membership_id end, 'chat', 2
      from messages reply join messages parent on parent.id = reply.parent_id, me, since
     where reply.created_at > since.t and reply.deleted_at is null
       and ((reply.membership_id = me.id and parent.membership_id <> me.id)
         or (parent.membership_id = me.id and reply.membership_id <> me.id))
  ),
  scored as (
    select s.other, sum(s.pts) as score,
           (array_agg(s.how order by s.pts desc))[1] as top_how
      from signals s
      join set_memberships om on om.id = s.other and om.set_id = p_set and om.status = 'active'
     group by s.other
  ),
  frequent as (
    select other as membership_id,
           case top_how when 'visit' then 'You visit often' when 'card' then 'You swapped cards' else 'You chat often' end as reason,
           'frequent'::text as kind, score, row_number() over (order by score desc) as rn
      from scored
     order by score desc
     -- Up to half the strip, so classmates near you still show.
     limit greatest(ceil(least(greatest(p_limit, 1), 24) / 2.0)::int, 1)
  ),
  near as (
    select n.membership_id, n.reason, 'near'::text as kind
      from public.people_near_me(p_set, 24) n
     where n.membership_id not in (select membership_id from frequent)
  )
  select membership_id, reason, kind from (
    select membership_id, reason, kind, 0 as grp, rn as ord from frequent
    union all
    select membership_id, reason, kind, 1, row_number() over () from near
  ) x
  order by grp, ord
  limit least(greatest(p_limit, 1), 24);
$$;
grant execute on function public.your_people(uuid, int) to authenticated;
