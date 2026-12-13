-- ============================================================================
-- SetHub — 0069 WEB PUSH (installed-app notifications + icon badge)
--
-- * push_subscriptions: one row per device per user (the browser's push
--   endpoint + keys). Written only through push_subscribe / push_unsubscribe
--   so a shared phone moves to whoever is signed in now.
-- * Everything that already lands in `notifications` (events, dues, elections,
--   payments, approvals …) is pushed by one statement-level trigger.
-- * Chat:
--     - new channel message  -> push to channel members whose level is "all"
--                               (push only; it doesn't clutter the bell)
--     - @mention / @everyone -> bell notification (pushed) for members whose
--                               level is "all" or "mentions"
--     - reply in a thread    -> bell notification to the parent's author and
--                               earlier repliers
--     - reaction             -> bell notification to the message's author
--   Every chat path checks: still an active member of the set AND of the
--   channel, not the person who acted, channel not muted (is_muted /
--   notify_level), set not muted, and the member's topic preferences.
-- * The send-push Edge Function delivers to devices, honours quiet hours and
--   sets the icon badge to unread notifications + unread channel messages.
-- * Secrets (webhook secret, VAPID keys) live in Vault; the RPCs that read
--   them are service_role only.
-- * Every trigger swallows its own errors: push can never block a message,
--   reaction or notification from saving.
-- ============================================================================

create extension if not exists pg_net with schema extensions;

create table if not exists public.push_subscriptions (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) on delete cascade,
  endpoint      text not null unique,
  p256dh        text not null,
  auth          text not null,
  user_agent    text,
  created_at    timestamptz not null default now(),
  last_seen_at  timestamptz not null default now()
);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions(user_id);
alter table public.push_subscriptions enable row level security;
drop policy if exists push_subscriptions_read_own on public.push_subscriptions;
create policy push_subscriptions_read_own on public.push_subscriptions
  for select to authenticated using (user_id = auth.uid());
revoke insert, update, delete on public.push_subscriptions from anon, authenticated;

-- Webhook secret shared by Postgres and the Edge Function (never leaves Vault).
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'push_webhook_secret') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'push_webhook_secret',
      'Shared secret for the send-push Edge Function');
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Device registration (called by the app each time it opens)
-- ---------------------------------------------------------------------------
create or replace function public.push_subscribe(p_endpoint text, p_p256dh text, p_auth text, p_user_agent text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  if p_endpoint is null or p_endpoint !~ '^https://' then raise exception 'Invalid push endpoint.'; end if;
  insert into push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth, left(p_user_agent, 300))
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth,
        user_agent = excluded.user_agent, last_seen_at = now();
end $$;

create or replace function public.push_unsubscribe(p_endpoint text)
returns void language sql security definer set search_path = public as $$
  delete from push_subscriptions where endpoint = p_endpoint and user_id = auth.uid();
$$;

-- Public half of the VAPID key pair (the browser needs it to subscribe).
create or replace function public.push_public_key()
returns text language sql stable security definer set search_path = public as $$
  select (decrypted_secret::jsonb) ->> 'publicKey' from vault.decrypted_secrets where name = 'push_vapid_keys';
$$;

revoke all on function public.push_subscribe(text, text, text, text) from public, anon;
revoke all on function public.push_unsubscribe(text) from public, anon;
grant execute on function public.push_subscribe(text, text, text, text) to authenticated;
grant execute on function public.push_unsubscribe(text) to authenticated;
grant execute on function public.push_public_key() to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Service-role helpers used by the Edge Function
-- ---------------------------------------------------------------------------
create or replace function public.push_check_secret(p_secret text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from vault.decrypted_secrets where name = 'push_webhook_secret' and decrypted_secret = p_secret);
$$;

create or replace function public.push_vapid_keys()
returns jsonb language sql stable security definer set search_path = public as $$
  select decrypted_secret::jsonb from vault.decrypted_secrets where name = 'push_vapid_keys';
$$;

-- Stores the generated key pair once; later calls return the stored pair.
create or replace function public.push_vapid_init(p_keys jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v jsonb;
begin
  select decrypted_secret::jsonb into v from vault.decrypted_secrets where name = 'push_vapid_keys';
  if v is not null then return v; end if;
  perform vault.create_secret(p_keys::text, 'push_vapid_keys', 'VAPID key pair for Web Push');
  return p_keys;
end $$;

create or replace function public.push_forget(p_endpoint text)
returns void language sql security definer set search_path = public as $$
  delete from push_subscriptions where endpoint = p_endpoint;
$$;

-- Each device of the given users, with that user's badge count and quiet hours.
-- Badge = unread bell notifications + unread messages in channels set to "all"
-- (messages that @mention you are already counted as a notification).
create or replace function public.push_targets(p_users uuid[])
returns table (user_id uuid, endpoint text, p256dh text, auth text, badge int,
               quiet_start time, quiet_end time, timezone text)
language sql stable security definer set search_path = public, app as $$
  with u as (select distinct unnest(p_users) as user_id),
  counts as (
    select u.user_id,
      least(99,
        (select count(*) from notifications n
          where n.user_id = u.user_id and n.read_at is null and n.archived_at is null)
      + (select count(*)
           from set_memberships sm
           join channel_members cm on cm.membership_id = sm.id
           join channels c on c.id = cm.channel_id and c.archived_at is null
           join messages m on m.channel_id = cm.channel_id
          where sm.user_id = u.user_id and sm.status = 'active'
            and not cm.is_muted and cm.notify_level = 'all'
            and m.parent_id is null and m.deleted_at is null and m.kind <> 'system'
            and m.author_id is distinct from u.user_id
            and not (sm.id = any (m.mentions)) and not m.mentions_everyone
            and m.created_at > coalesce(cm.last_read_at, cm.joined_at))
      )::int as badge
    from u
  )
  select s.user_id, s.endpoint, s.p256dh, s.auth, c.badge,
         np.quiet_hours_start, np.quiet_hours_end, p.timezone
    from push_subscriptions s
    join counts c on c.user_id = s.user_id
    left join notification_preferences np on np.user_id = s.user_id
    left join profiles p on p.id = s.user_id;
$$;

revoke all on function public.push_check_secret(text) from public, anon, authenticated;
revoke all on function public.push_vapid_keys() from public, anon, authenticated;
revoke all on function public.push_vapid_init(jsonb) from public, anon, authenticated;
revoke all on function public.push_forget(text) from public, anon, authenticated;
revoke all on function public.push_targets(uuid[]) from public, anon, authenticated;
grant execute on function public.push_check_secret(text) to service_role;
grant execute on function public.push_vapid_keys() to service_role;
grant execute on function public.push_vapid_init(jsonb) to service_role;
grant execute on function public.push_forget(text) to service_role;
grant execute on function public.push_targets(uuid[]) to service_role;

-- ---------------------------------------------------------------------------
-- Dispatch: one HTTP call to the Edge Function per batch, async via pg_net.
-- items: [{ user_id, title, body, href, tag, priority }]
-- ---------------------------------------------------------------------------
create or replace function app.push_dispatch(p_items jsonb)
returns void language plpgsql security definer set search_path = public, app, extensions as $$
declare v_items jsonb; v_secret text;
begin
  if p_items is null or jsonb_array_length(p_items) = 0 then return; end if;
  -- Only people who have at least one device turned on.
  select coalesce(jsonb_agg(i), '[]'::jsonb) into v_items
    from jsonb_array_elements(p_items) i
   where exists (select 1 from push_subscriptions s where s.user_id = (i ->> 'user_id')::uuid);
  if jsonb_array_length(v_items) = 0 then return; end if;

  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'push_webhook_secret';
  perform net.http_post(
    url := 'https://jzqttnzeraaubjsvxdjc.supabase.co/functions/v1/send-push',
    body := jsonb_build_object('items', v_items),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_secret),
    timeout_milliseconds := 8000
  );
exception when others then
  raise warning 'push_dispatch failed: %', sqlerrm;
end $$;

-- Is this user an active member of the set, in this channel, and not muting it?
create or replace function app.push_channel_level(p_channel uuid, p_user uuid)
returns text language sql stable security definer set search_path = public, app as $$
  select case
           when cm.is_muted or coalesce(snp.muted, false) then 'none'
           else cm.notify_level
         end
    from channel_members cm
    join set_memberships sm on sm.id = cm.membership_id
    left join set_notification_preferences snp on snp.membership_id = sm.id
   where cm.channel_id = p_channel and sm.user_id = p_user and sm.status = 'active'
   limit 1;
$$;

-- ---------------------------------------------------------------------------
-- 1. Bell notifications -> push
-- ---------------------------------------------------------------------------
create or replace function app.push_on_notifications()
returns trigger language plpgsql security definer set search_path = public, app as $$
begin
  perform app.push_dispatch((
    select coalesce(jsonb_agg(jsonb_build_object(
             'user_id', n.user_id,
             'title', n.title,
             'body', n.body,
             'href', coalesce(n.href, case when n.set_id is not null then '/s/' || n.set_id || '/notifications' else '/app' end),
             'tag', coalesce(n.source_type || '-' || n.source_id::text, n.id::text),
             'priority', n.priority)), '[]'::jsonb)
      from new_rows n
     where n.read_at is null and n.archived_at is null));
  return null;
exception when others then
  raise warning 'push_on_notifications failed: %', sqlerrm;
  return null;
end $$;

drop trigger if exists trg_push_notifications on public.notifications;
create trigger trg_push_notifications
  after insert on public.notifications
  referencing new table as new_rows
  for each statement execute function app.push_on_notifications();

-- ---------------------------------------------------------------------------
-- 2. Chat messages
-- ---------------------------------------------------------------------------
create or replace function app.push_on_message()
returns trigger language plpgsql security definer set search_path = public, app as $$
declare
  c channels;
  v_author text;
  v_text text;
  v_href text;
  v_mentioned uuid[] := '{}';
  r record;
begin
  if new.kind = 'system' or new.deleted_at is not null or new.author_id is null then return null; end if;
  -- Bulk/history imports (e.g. an integration back-filling old messages) never ping.
  if new.created_at < now() - interval '10 minutes' then return null; end if;

  select * into c from channels where id = new.channel_id;
  if not found or c.archived_at is not null then return null; end if;

  select coalesce(nullif(display_name, ''), 'Someone') into v_author from profiles where id = new.author_id;
  v_author := coalesce(v_author, 'Someone');
  v_text := left(coalesce(nullif(new.body_plain, ''), nullif(new.body, ''),
              case new.kind when 'image' then 'Sent a photo' when 'file' then 'Sent a file'
                            when 'poll' then 'Started a poll' when 'event' then 'Shared an event' else 'New message' end), 180);
  v_href := '/s/' || c.set_id || '/chat/' || c.id || '?m=' || new.id;

  -- Thread reply: tell the parent's author and earlier repliers.
  if new.parent_id is not null then
    for r in
      select distinct u.user_id from (
        select author_id as user_id from messages where id = new.parent_id
        union
        select author_id from messages where parent_id = new.parent_id and deleted_at is null
      ) u
      where u.user_id is not null and u.user_id <> new.author_id
        and coalesce(app.push_channel_level(c.id, u.user_id), 'none') <> 'none'
    loop
      perform app.notify_user(r.user_id, c.set_id, c.department_id, 'reply',
        v_author || ' replied in #' || c.name, v_text, v_href, 'chat', 'normal',
        new.author_id, 'message_thread', new.parent_id, 'messages');
    end loop;
    return null;
  end if;

  -- @mentions and @everyone go to the bell (and from there to push).
  for r in
    select sm.user_id
      from channel_members cm
      join set_memberships sm on sm.id = cm.membership_id
     where cm.channel_id = c.id and sm.status = 'active'
       and sm.user_id <> new.author_id
       and (new.mentions_everyone or sm.id = any (new.mentions))
       and coalesce(app.push_channel_level(c.id, sm.user_id), 'none') <> 'none'
  loop
    v_mentioned := v_mentioned || r.user_id;
    perform app.notify_user(r.user_id, c.set_id, c.department_id, 'mention',
      v_author || ' mentioned you in #' || c.name, v_text, v_href, 'chat', 'normal',
      new.author_id, 'message', new.id, 'mentions');
  end loop;

  -- Everyone else in the channel who wants every message: push only.
  perform app.push_dispatch((
    select coalesce(jsonb_agg(jsonb_build_object(
             'user_id', sm.user_id,
             'title', v_author || ' in #' || c.name,
             'body', v_text,
             'href', v_href,
             'tag', 'chat-' || c.id,
             'priority', 'normal')), '[]'::jsonb)
      from channel_members cm
      join set_memberships sm on sm.id = cm.membership_id
      left join set_notification_preferences snp on snp.membership_id = sm.id
      left join notification_preferences np on np.user_id = sm.user_id
     where cm.channel_id = c.id and sm.status = 'active'
       and sm.user_id <> new.author_id
       and not (sm.user_id = any (v_mentioned))
       and not cm.is_muted and cm.notify_level = 'all'
       and not coalesce(snp.muted, false)
       and coalesce(np.messages, true)));
  return null;
exception when others then
  raise warning 'push_on_message failed: %', sqlerrm;
  return null;
end $$;

drop trigger if exists trg_push_message on public.messages;
create trigger trg_push_message
  after insert on public.messages
  for each row execute function app.push_on_message();

-- ---------------------------------------------------------------------------
-- 3. Reactions -> tell the message's author
-- ---------------------------------------------------------------------------
create or replace function app.push_on_reaction()
returns trigger language plpgsql security definer set search_path = public, app as $$
declare
  m messages;
  c channels;
  v_reactor uuid;
  v_name text;
begin
  select * into m from messages where id = new.message_id;
  if not found or m.author_id is null or m.deleted_at is not null then return null; end if;

  select user_id into v_reactor from set_memberships where id = new.membership_id;
  if v_reactor is null or v_reactor = m.author_id then return null; end if;
  if coalesce(app.push_channel_level(m.channel_id, m.author_id), 'none') = 'none' then return null; end if;

  select * into c from channels where id = m.channel_id;
  select coalesce(nullif(display_name, ''), 'Someone') into v_name from profiles where id = v_reactor;

  perform app.notify_user(m.author_id, c.set_id, c.department_id, 'reaction',
    coalesce(v_name, 'Someone') || ' reacted ' || new.emoji || ' to your message',
    left(coalesce(nullif(m.body_plain, ''), nullif(m.body, ''), 'Your message in #' || c.name), 140),
    '/s/' || c.set_id || '/chat/' || c.id || '?m=' || m.id, 'chat', 'low',
    v_reactor, 'message_reaction', new.id, 'messages');
  return null;
exception when others then
  raise warning 'push_on_reaction failed: %', sqlerrm;
  return null;
end $$;

drop trigger if exists trg_push_reaction on public.message_reactions;
create trigger trg_push_reaction
  after insert on public.message_reactions
  for each row execute function app.push_on_reaction();
