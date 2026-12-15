-- Numbers for SetHub admins: growth, activity, sets, invites, installs and money.
-- Counts and totals only: no message text, no names of payers, no individual payments.
-- Only platform admins can call it.

create or replace function public.platform_numbers()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, app, auth
as $$
declare
  result jsonb;
begin
  if not app.is_platform_admin() then
    raise exception 'not allowed' using errcode = '42501';
  end if;

  with
  activity as (
    select u.id,
           u.created_at,
           greatest(u.last_sign_in_at, p.last_seen_at) as last_active,
           p.onboarded_at
    from auth.users u
    left join profiles p on p.id = u.id
  ),
  weeks as (
    select generate_series(date_trunc('week', now()) - interval '11 weeks',
                           date_trunc('week', now()), interval '1 week') as wk
  ),
  live_sets as (
    select * from sets where archived_at is null
  )
  select jsonb_build_object(
    'generated_at', now(),
    'totals', jsonb_build_object(
      'accounts',        (select count(*) from activity),
      'onboarded',       (select count(*) from activity where onboarded_at is not null),
      'new_7d',          (select count(*) from activity where created_at > now() - interval '7 days'),
      'new_30d',         (select count(*) from activity where created_at > now() - interval '30 days'),
      'active_1d',       (select count(*) from activity where last_active > now() - interval '1 day'),
      'active_7d',       (select count(*) from activity where last_active > now() - interval '7 days'),
      'active_30d',      (select count(*) from activity where last_active > now() - interval '30 days'),
      'sets',            (select count(*) from live_sets),
      'verified_sets',   (select count(*) from live_sets where verified_at is not null),
      'schools_with_sets', (select count(distinct institution_id) from live_sets),
      'members',         (select count(*) from set_memberships m join live_sets s on s.id = m.set_id where m.status = 'active'),
      'pending_members', (select count(*) from set_memberships m join live_sets s on s.id = m.set_id where m.status = 'pending'),
      'members_in_2plus_sets', (select count(*) from (select user_id from set_memberships where status = 'active' group by user_id having count(*) > 1) x),
      'messages_7d',     (select count(*) from messages where created_at > now() - interval '7 days' and deleted_at is null)
                         + (select count(*) from direct_messages where created_at > now() - interval '7 days' and deleted_at is null),
      'upcoming_events', (select count(*) from events e join live_sets s on s.id = e.set_id where e.starts_at > now()),
      'rsvps_going',     (select count(*) from event_rsvps r join events e on e.id = r.event_id where e.starts_at > now() and r.status::text = 'going')
    ),
    'weekly', (
      select jsonb_agg(jsonb_build_object(
        'week', to_char(w.wk, 'YYYY-MM-DD'),
        'signups',  (select count(*) from activity a where a.created_at >= w.wk and a.created_at < w.wk + interval '1 week'),
        'joins',    (select count(*) from set_memberships m where coalesce(m.joined_at, m.created_at) >= w.wk and coalesce(m.joined_at, m.created_at) < w.wk + interval '1 week' and m.status = 'active'),
        'sets',     (select count(*) from sets s where s.created_at >= w.wk and s.created_at < w.wk + interval '1 week'),
        'messages', (select count(*) from messages x where x.created_at >= w.wk and x.created_at < w.wk + interval '1 week' and x.deleted_at is null)
                    + (select count(*) from direct_messages x where x.created_at >= w.wk and x.created_at < w.wk + interval '1 week' and x.deleted_at is null),
        'posters',  (select count(distinct x.author_id) from messages x where x.created_at >= w.wk and x.created_at < w.wk + interval '1 week')
      ) order by w.wk)
      from weeks w
    ),
    'invites', jsonb_build_object(
      'created',   (select count(*) from invites),
      'live',      (select count(*) from invites where revoked_at is null and (expires_at is null or expires_at > now())),
      'used',      (select coalesce(sum(use_count), 0) from invites),
      'joined_via_invite', (select count(*) from set_memberships where invite_id is not null and status = 'active')
    ),
    'installs', jsonb_build_object(
      'prompt_shown',     (select count(distinct user_id) from app_install_events where event = 'prompt_shown'),
      'installed',        (select count(distinct user_id) from app_install_events where event = 'installed'),
      'opened_installed', (select count(distinct user_id) from app_install_events where event = 'opened_installed'),
      'notifications_on', (select count(distinct user_id) from app_install_events where event = 'notifications_on'),
      'by_os', (select coalesce(jsonb_object_agg(os, n), '{}'::jsonb) from (
                 select coalesce(nullif(os, ''), 'other') as os, count(distinct user_id) as n
                 from app_install_events where event in ('installed', 'opened_installed') group by 1) t)
    ),
    'money', (
      select coalesce(jsonb_agg(jsonb_build_object('currency', currency, 'confirmed', total, 'payments', n, 'awaiting', awaiting) order by total desc), '[]'::jsonb)
      from (
        select currency,
               sum(amount) filter (where status::text in ('confirmed', 'partial')) as total,
               count(*) filter (where status::text in ('confirmed', 'partial')) as n,
               count(*) filter (where status::text in ('pending', 'submitted')) as awaiting
        from payments group by currency
      ) t
    ),
    'sets_detail', (
      select coalesce(jsonb_agg(row order by (row->>'members')::int desc), '[]'::jsonb)
      from (
        select jsonb_build_object(
          'id', s.id,
          'name', s.name,
          'school', coalesce(i.short_name, i.name),
          'created_at', s.created_at,
          'verified', s.verified_at is not null,
          'members', (select count(*) from set_memberships m where m.set_id = s.id and m.status = 'active'),
          'pending', (select count(*) from set_memberships m where m.set_id = s.id and m.status = 'pending'),
          'joined_7d', (select count(*) from set_memberships m where m.set_id = s.id and m.status = 'active' and coalesce(m.joined_at, m.created_at) > now() - interval '7 days'),
          'active_7d', (select count(*) from set_memberships m join activity a on a.id = m.user_id where m.set_id = s.id and m.status = 'active' and a.last_active > now() - interval '7 days'),
          'messages_30d', (select count(*) from messages x join set_memberships m on m.id = x.membership_id where m.set_id = s.id and x.created_at > now() - interval '30 days' and x.deleted_at is null),
          'invites_used', (select coalesce(sum(v.use_count), 0) from invites v where v.set_id = s.id),
          'upcoming_events', (select count(*) from events e where e.set_id = s.id and e.starts_at > now()),
          'collected', (select coalesce(sum(p.amount), 0) from payments p where p.set_id = s.id and p.status::text in ('confirmed', 'partial')),
          'currency', s.currency
        ) as row
        from live_sets s
        left join institutions i on i.id = s.institution_id
      ) t
    )
  ) into result;

  return result;
end;
$$;

revoke all on function public.platform_numbers() from public, anon;
grant execute on function public.platform_numbers() to authenticated;
