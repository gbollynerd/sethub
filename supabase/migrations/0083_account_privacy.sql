-- 0083: account privacy for the public launch (NDPA / GDPR).
--
-- 1. Age confirmation: profiles.age_confirmed_at. Email sign-ups confirm on the
--    form (passed through user metadata); Google sign-ups confirm on /welcome.
--    Existing members (adult alumni who joined before the gate) are
--    grandfathered with their sign-up date.
-- 2. Self-serve account deletion with a 30-day grace period:
--    request_account_deletion / cancel_account_deletion / my_account_deletion.
--    Set owners must hand over (or delete) their sets first.
-- 3. app.purge_account anonymises an account once the grace period ends:
--    personal details are wiped, the person leaves every set, sign-in is
--    disabled and their sessions end. Records that belong to the set (payments
--    in the ledger, messages, votes) stay, shown as "Former member", so set
--    finances and history remain intact. A daily pg_cron job runs it.
-- 4. export_my_data(): everything SetHub holds about the caller, as JSON.

-- 1 ─────────────────────────────────────────────────────────────────────────
alter table public.profiles add column if not exists age_confirmed_at timestamptz;
update public.profiles set age_confirmed_at = created_at where age_confirmed_at is null;

create or replace function app.profile_age_from_metadata()
returns trigger language plpgsql security definer set search_path = public, auth as $$
begin
  if new.age_confirmed_at is null and exists (
       select 1 from auth.users u where u.id = new.id and (u.raw_user_meta_data->>'age_confirmed') = 'true') then
    new.age_confirmed_at := now();
  end if;
  return new;
end $$;
drop trigger if exists trg_profile_age on public.profiles;
create trigger trg_profile_age before insert on public.profiles
  for each row execute function app.profile_age_from_metadata();

-- 2 ─────────────────────────────────────────────────────────────────────────
create table if not exists public.account_deletion_requests (
  user_id      uuid primary key references public.profiles(id) on delete cascade,
  reason       text check (reason is null or length(reason) <= 500),
  requested_at timestamptz not null default now(),
  purge_after  timestamptz not null default now() + interval '30 days',
  purged_at    timestamptz
);
alter table public.account_deletion_requests enable row level security;
revoke all on public.account_deletion_requests from anon;
create policy account_deletion_requests_own on public.account_deletion_requests
  for select to authenticated
  using (user_id = (select auth.uid()) or (select app.is_platform_admin()));

create or replace function public.request_account_deletion(p_reason text default null)
returns timestamptz language plpgsql security definer set search_path = public, app as $$
declare v_uid uuid := auth.uid(); v_sets text; v_when timestamptz;
begin
  if v_uid is null then raise exception 'Sign in first.'; end if;
  select string_agg(s.name, ', ') into v_sets
    from sets s where s.owner_id = v_uid;
  if v_sets is not null then
    raise exception 'You own %. Hand it over to another member (Manage set → Transfer ownership) or ask for it to be deleted before deleting your account.', v_sets;
  end if;
  insert into account_deletion_requests (user_id, reason)
  values (v_uid, nullif(left(btrim(coalesce(p_reason, '')), 500), ''))
  on conflict (user_id) do update
     set reason = excluded.reason, requested_at = now(), purge_after = now() + interval '30 days', purged_at = null
  returning purge_after into v_when;
  return v_when;
end $$;

create or replace function public.cancel_account_deletion()
returns void language sql security definer set search_path = public as $$
  delete from account_deletion_requests where user_id = auth.uid() and purged_at is null;
$$;

create or replace function public.my_account_deletion()
returns table (requested_at timestamptz, purge_after timestamptz)
language sql stable security definer set search_path = public as $$
  select requested_at, purge_after from account_deletion_requests
   where user_id = auth.uid() and purged_at is null;
$$;

revoke execute on function public.request_account_deletion(text) from anon, public;
revoke execute on function public.cancel_account_deletion() from anon, public;
revoke execute on function public.my_account_deletion() from anon, public;
grant execute on function public.request_account_deletion(text) to authenticated;
grant execute on function public.cancel_account_deletion() to authenticated;
grant execute on function public.my_account_deletion() to authenticated;

-- 3 ─────────────────────────────────────────────────────────────────────────
create or replace function app.purge_account(p_user uuid)
returns void language plpgsql security definer set search_path = public, app, auth as $$
begin
  if exists (select 1 from sets where owner_id = p_user) then
    raise exception 'account % still owns a set', p_user;
  end if;
  perform set_config('app.membership_rpc', 'on', true);

  -- the person leaves every set; set-owned records stay
  update set_memberships
     set status = 'left', left_at = coalesce(left_at, now()),
         nickname = null, student_id = null, class_arm = null, course = null,
         hostel_room = null, prefect_position = null, clubs = '{}', fun_fact = null,
         verification_note = null, card_wall = 'me', featured = null, profile_layout = '{}'::jsonb,
         student_id_visible = false
   where user_id = p_user;
  delete from member_roles where membership_id in (select id from set_memberships where user_id = p_user);
  delete from channel_members where membership_id in (select id from set_memberships where user_id = p_user);
  delete from group_members where membership_id in (select id from set_memberships where user_id = p_user);
  delete from department_memberships where membership_id in (select id from set_memberships where user_id = p_user);

  -- personal records with no value to the set
  delete from businesses where owner_id = p_user;
  delete from push_subscriptions where user_id = p_user;
  delete from push_tokens where user_id = p_user;
  delete from notifications where user_id = p_user;
  delete from search_log where user_id = p_user;
  delete from user_presence where user_id = p_user;
  delete from profile_privacy where user_id = p_user;
  delete from notification_preferences where user_id = p_user;
  delete from platform_admins where user_id = p_user;
  delete from profile_views where viewer_membership_id in (select id from set_memberships where user_id = p_user)
                               or viewed_membership_id in (select id from set_memberships where user_id = p_user);

  -- the profile becomes "Former member"
  update profiles
     set email = 'deleted-' || p_user::text || '@users.invalid',
         first_name = 'Former', last_name = 'member',
         avatar_url = null, cover_url = null, phone = null, whatsapp = null, phone_verified = false,
         date_of_birth = null, gender = null, bio = null, country = null, state = null, city = null,
         employment = null, profession = null, employer = null,
         linkedin_url = null, x_url = null, instagram_url = null, facebook_url = null, website_url = null,
         suspended_at = now(), suspension_reason = 'Account deleted at the member''s request'
   where id = p_user;

  -- sign-in is disabled for good
  delete from auth.identities where user_id = p_user;
  delete from auth.sessions where user_id = p_user;
  update auth.users
     set email = 'deleted-' || p_user::text || '@users.invalid',
         phone = null, encrypted_password = '', raw_user_meta_data = '{}'::jsonb,
         banned_until = 'infinity'
   where id = p_user;

  update account_deletion_requests set purged_at = now(), reason = null where user_id = p_user;
end $$;
revoke all on function app.purge_account(uuid) from public, anon, authenticated;

create or replace function app.purge_due_accounts()
returns int language plpgsql security definer set search_path = public, app as $$
declare r record; n int := 0;
begin
  for r in select user_id from account_deletion_requests
            where purged_at is null and purge_after <= now() loop
    begin
      perform app.purge_account(r.user_id);
      n := n + 1;
    exception when others then
      raise warning 'purge of % skipped: %', r.user_id, sqlerrm;
    end;
  end loop;
  return n;
end $$;
revoke all on function app.purge_due_accounts() from public, anon, authenticated;

create extension if not exists pg_cron;
do $$
begin
  perform cron.unschedule('sethub-purge-deleted-accounts')
    where exists (select 1 from cron.job where jobname = 'sethub-purge-deleted-accounts');
  perform cron.schedule('sethub-purge-deleted-accounts', '17 3 * * *', 'select app.purge_due_accounts()');
end $$;

-- 4 ─────────────────────────────────────────────────────────────────────────
create or replace function public.export_my_data()
returns jsonb language sql stable security definer set search_path = public, app as $$
  with me as (select auth.uid() as uid),
  mem as (select m.* from set_memberships m, me where m.user_id = me.uid)
  select jsonb_build_object(
    'exported_at', now(),
    'account', (select jsonb_build_object('id', u.id, 'email', u.email, 'created_at', u.created_at,
                                          'last_sign_in_at', u.last_sign_in_at)
                  from auth.users u, me where u.id = me.uid),
    'profile', (select to_jsonb(p) from profiles p, me where p.id = me.uid),
    'privacy', (select to_jsonb(pp) - 'user_id' from profile_privacy pp, me where pp.user_id = me.uid),
    'notification_preferences', (select to_jsonb(n) - 'user_id' from notification_preferences n, me where n.user_id = me.uid),
    'memberships', coalesce((select jsonb_agg(to_jsonb(m) || jsonb_build_object('set_name', s.name,
                                  'school', i.name, 'roles',
                                  (select jsonb_agg(r.name) from member_roles mr join set_roles r on r.id = mr.role_id
                                    where mr.membership_id = m.id)))
                               from mem m join sets s on s.id = m.set_id join institutions i on i.id = s.institution_id), '[]'),
    'businesses', coalesce((select jsonb_agg(to_jsonb(b)) from businesses b, me where b.owner_id = me.uid), '[]'),
    'payments', coalesce((select jsonb_agg(to_jsonb(p)) from payments p where p.membership_id in (select id from mem)), '[]'),
    'dues_assignments', coalesce((select jsonb_agg(to_jsonb(d)) from dues_assignments d where d.membership_id in (select id from mem)), '[]'),
    'messages', coalesce((select jsonb_agg(jsonb_build_object('channel_id', x.channel_id, 'body', x.body, 'created_at', x.created_at) order by x.created_at)
                            from messages x where x.membership_id in (select id from mem) and x.deleted_at is null), '[]'),
    'direct_messages', coalesce((select jsonb_agg(jsonb_build_object('thread_id', x.thread_id, 'body', x.body, 'created_at', x.created_at) order by x.created_at)
                                   from direct_messages x where x.membership_id in (select id from mem)), '[]'),
    'greeting_cards_sent', coalesce((select jsonb_agg(to_jsonb(g)) from greeting_cards g where g.sender_membership_id in (select id from mem)), '[]'),
    'greeting_cards_received', coalesce((select jsonb_agg(to_jsonb(g)) from greeting_cards g where g.recipient_membership_id in (select id from mem)), '[]'),
    'event_rsvps', coalesce((select jsonb_agg(to_jsonb(r)) from event_rsvps r where r.membership_id in (select id from mem)), '[]'),
    'poll_votes', coalesce((select jsonb_agg(to_jsonb(v)) from poll_votes v where v.membership_id in (select id from mem)), '[]'),
    'quiz_attempts', coalesce((select jsonb_agg(to_jsonb(a)) from quiz_attempts a where a.membership_id in (select id from mem)), '[]'),
    'push_devices', (select count(*) from push_subscriptions s, me where s.user_id = me.uid),
    'deletion_request', (select to_jsonb(d) - 'user_id' from account_deletion_requests d, me where d.user_id = me.uid)
  );
$$;
revoke execute on function public.export_my_data() from anon, public;
grant execute on function public.export_my_data() to authenticated;
