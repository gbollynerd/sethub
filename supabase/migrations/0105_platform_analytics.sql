-- ============================================================================
-- SetHub — 0105 PLATFORM ANALYTICS
-- What the SetHub admin dashboard shows. Counts and totals only: no message
-- text, nobody's name, no single payment. Needs the 'numbers.view' permission.
-- Days, weeks and months follow Lagos time.
-- ============================================================================

-- When someone was last here: signed in, or had SetHub open.
create or replace function app.platform_accounts()
returns table (id uuid, created_at timestamptz, onboarded_at timestamptz, last_active timestamptz)
language sql stable security definer set search_path = public, app as $$
  select u.id, u.created_at, p.onboarded_at, greatest(u.last_sign_in_at, p.last_seen_at, w.last_seen_at)
    from auth.users u left join profiles p on p.id = u.id left join user_presence w on w.user_id = u.id;
$$;

-- Everything members did between two moments, as (when, who, which set, what).
create or replace function app.platform_actions(p_from timestamptz, p_to timestamptz)
returns table (at timestamptz, user_id uuid, set_id uuid, kind text)
language sql stable security definer set search_path = public, app as $$
  select x.at, m.user_id, m.set_id, x.kind from (
    select created_at as at, membership_id, 'messages' as kind from messages where deleted_at is null and created_at >= p_from and created_at < p_to
    union all select created_at, membership_id, 'direct_messages' from direct_messages where deleted_at is null and created_at >= p_from and created_at < p_to
    union all select created_at, sender_membership_id, 'cards' from greeting_cards where created_at >= p_from and created_at < p_to
    union all select created_at, membership_id, 'reactions' from message_reactions where created_at >= p_from and created_at < p_to
    union all select created_at, membership_id, 'reactions' from card_reactions where created_at >= p_from and created_at < p_to
    union all select responded_at, membership_id, 'rsvps' from event_rsvps where responded_at >= p_from and responded_at < p_to
    union all select max(created_at), membership_id, 'poll_votes' from poll_votes where created_at >= p_from and created_at < p_to group by poll_id, membership_id
    union all select submitted_at, membership_id, 'quiz_plays' from quiz_attempts where voided_at is null and submitted_at >= p_from and submitted_at < p_to
    union all select cast_at, membership_id, 'election_votes' from election_ballots where cast_at >= p_from and cast_at < p_to
    union all select created_at, membership_id, 'payments' from payments where membership_id is not null and created_at >= p_from and created_at < p_to
  ) x join set_memberships m on m.id = x.membership_id
  union all
  select y.at, y.user_id, y.set_id, y.kind from (
    select created_at as at, created_by as user_id, set_id, 'announcements' as kind from announcements where created_at >= p_from and created_at < p_to
    union all select created_at, created_by, set_id, 'events' from events where created_at >= p_from and created_at < p_to
    union all select created_at, uploaded_by, set_id, 'documents' from documents where created_at >= p_from and created_at < p_to
    union all select am.created_at, am.uploaded_by, a.set_id, 'photos' from album_media am join albums a on a.id = am.album_id where am.created_at >= p_from and am.created_at < p_to
  ) y where y.user_id is not null;
$$;
revoke execute on function app.platform_accounts(), app.platform_actions(timestamptz, timestamptz) from public, anon, authenticated;

create or replace function public.platform_analytics(p_range text default '30d')
returns jsonb language plpgsql stable security definer set search_path = public, app set jit = off as $$
declare
  tz constant text := 'Africa/Lagos';
  v_unit text; v_steps int; v_from timestamptz; v_prev timestamptz; v_now timestamptz := now();
  r jsonb;
begin
  if not app.platform_can('numbers.view') then raise exception 'You don''t have access to the numbers.'; end if;
  select u, s into v_unit, v_steps from (values ('7d','day',7), ('30d','day',30), ('13w','week',13), ('12m','month',12)) t(k, u, s) where k = p_range;
  if v_unit is null then raise exception 'Choose 7d, 30d, 13w or 12m.'; end if;
  v_from := (date_trunc(v_unit, v_now at time zone tz) - (v_steps - 1) * ('1 ' || v_unit)::interval) at time zone tz;
  v_prev := v_from - (v_now - v_from);

  with
  acc as materialized (select * from app.platform_accounts()),
  act as materialized (select * from app.platform_actions(v_prev, v_now)),
  live as materialized (select * from sets where archived_at is null),
  mem as materialized (select m.*, coalesce(m.joined_at, m.created_at) as joined from set_memberships m join live s on s.id = m.set_id),
  prof as materialized (select p.* from profiles p join acc a on a.id = p.id),
  pay as materialized (select p.*, coalesce(p.paid_at, p.created_at) as at from payments p where status::text in ('confirmed', 'partial')),
  b as (select g as lo, (g + ('1 ' || v_unit)::interval) as hi from generate_series(v_from at time zone tz, date_trunc(v_unit, v_now at time zone tz), ('1 ' || v_unit)::interval) g),
  bk as (select lo, lo at time zone tz as f, hi at time zone tz as t from b)
  select jsonb_build_object(
    'generated_at', v_now, 'unit', v_unit, 'from', v_from, 'previous_from', v_prev,
    'totals', jsonb_build_object(
      'accounts', (select count(*) from acc),
      'onboarded', (select count(*) from acc where onboarded_at is not null),
      'active_1d', (select count(*) from acc where last_active > v_now - interval '1 day'),
      'active_7d', (select count(*) from acc where last_active > v_now - interval '7 days'),
      'active_30d', (select count(*) from acc where last_active > v_now - interval '30 days'),
      'sets', (select count(*) from live), 'verified_sets', (select count(*) from live where status = 'verified'),
      'members', (select count(*) from mem where status = 'active'),
      'pending_members', (select count(*) from mem where status = 'pending'),
      'multi_set', (select count(*) from (select user_id from mem where status = 'active' group by 1 having count(*) > 1) x),
      'no_set', (select count(*) from acc a where not exists (select 1 from mem m where m.user_id = a.id and m.status in ('active', 'pending'))),
      'schools', (select count(*) from institutions where is_active),
      'schools_hidden', (select count(*) from institutions where not is_active),
      'schools_with_sets', (select count(distinct institution_id) from live),
      'upcoming_events', (select count(*) from events e join live s on s.id = e.set_id where e.starts_at > v_now),
      'businesses', (select count(*) from businesses where is_published)),
    'period', (select jsonb_object_agg(k, jsonb_build_object('now', a, 'before', c)) from (
        select 'signups' k, count(*) filter (where created_at >= v_from) a, count(*) filter (where created_at >= v_prev and created_at < v_from) c from acc
        union all select 'joins', count(*) filter (where joined >= v_from), count(*) filter (where joined >= v_prev and joined < v_from) from mem where status = 'active'
        union all select 'new_sets', count(*) filter (where created_at >= v_from), count(*) filter (where created_at >= v_prev and created_at < v_from) from live
        union all select 'actions', count(*) filter (where at >= v_from), count(*) filter (where at < v_from) from act
        union all select 'people', count(distinct user_id) filter (where at >= v_from), count(distinct user_id) filter (where at < v_from) from act
        union all select 'messages', count(*) filter (where at >= v_from), count(*) filter (where at < v_from) from act where kind in ('messages', 'direct_messages')
        union all select 'payments', count(*) filter (where at >= v_from), count(*) filter (where at >= v_prev and at < v_from) from pay
      ) z),
    'series', (select jsonb_agg(jsonb_build_object(
        'at', to_char(lo, 'YYYY-MM-DD'),
        'signups', (select count(*) from acc where created_at >= f and created_at < t),
        'accounts', (select count(*) from acc where created_at < t),
        'joins', (select count(*) from mem where status = 'active' and joined >= f and joined < t),
        'members', (select count(*) from mem where status = 'active' and joined < t),
        'sets', (select count(*) from live where created_at < t),
        'new_sets', (select count(*) from live where created_at >= f and created_at < t),
        'messages', (select count(*) from act where kind in ('messages', 'direct_messages') and at >= f and at < t),
        'actions', (select count(*) from act where at >= f and at < t),
        'people', (select count(distinct user_id) from act where at >= f and at < t),
        'notified', (select count(*) from notifications where created_at >= f and created_at < t)
      ) order by lo) from bk),
    'people', jsonb_build_object(
      'steps', jsonb_build_array(
        (select count(*) from acc),
        (select count(*) from acc where onboarded_at is not null),
        (select count(*) from acc a where exists (select 1 from mem m where m.user_id = a.id and m.status = 'active')),
        (select count(*) from acc a where exists (select 1 from mem m where m.user_id = a.id and m.status = 'active') and exists (select 1 from prof p where p.id = a.id and p.avatar_url is not null)),
        (select count(distinct user_id) from app.platform_actions('-infinity', 'infinity'))),
      'last_active', (select jsonb_build_object(
        'today', count(*) filter (where last_active > v_now - interval '1 day'),
        'week', count(*) filter (where last_active <= v_now - interval '1 day' and last_active > v_now - interval '7 days'),
        'month', count(*) filter (where last_active <= v_now - interval '7 days' and last_active > v_now - interval '30 days'),
        'older', count(*) filter (where last_active <= v_now - interval '30 days'),
        'never', count(*) filter (where last_active is null)) from acc),
      'profile', (select jsonb_build_object(
        'photo', count(*) filter (where avatar_url is not null), 'phone', count(*) filter (where nullif(btrim(phone), '') is not null),
        'whatsapp', count(*) filter (where nullif(btrim(whatsapp), '') is not null), 'birthday', count(*) filter (where date_of_birth is not null),
        'work', count(*) filter (where nullif(btrim(profession), '') is not null or nullif(btrim(employer), '') is not null),
        'city', count(*) filter (where nullif(btrim(city), '') is not null), 'bio', count(*) filter (where nullif(btrim(bio), '') is not null),
        'social', count(*) filter (where coalesce(linkedin_url, x_url, instagram_url, facebook_url, website_url) is not null)) from prof),
      'countries', (select coalesce(jsonb_agg(jsonb_build_object('k', k, 'n', n) order by n desc, k), '[]') from (select coalesce(initcap(nullif(btrim(country), '')), '') k, count(*) n from prof group by 1) q),
      'states', (select coalesce(jsonb_agg(jsonb_build_object('k', k, 'n', n) order by n desc, k), '[]') from (select coalesce(nullif(btrim(state), ''), '') k, count(*) n from prof where lower(btrim(country)) = 'nigeria' group by 1) q),
      'ages', (select coalesce(jsonb_object_agg(k, n), '{}') from (select case when date_of_birth is null then 'unknown' else case when y < 25 then 'u25' when y < 35 then '25' when y < 45 then '35' when y < 55 then '45' else '55' end end k, count(*) n
                 from (select date_of_birth, extract(year from age(v_now, date_of_birth))::int y from prof) q group by 1) q2),
      'work', (select coalesce(jsonb_object_agg(k, n), '{}') from (select coalesce(employment::text, 'unknown') k, count(*) n from prof group by 1) q),
      'sign_in', (select coalesce(jsonb_object_agg(provider, n), '{}') from (select provider, count(distinct user_id) n from auth.identities group by 1) q)),
    'sets', jsonb_build_object(
      'status', (select coalesce(jsonb_object_agg(k, n), '{}') from (select status::text k, count(*) n from live group by 1) q),
      'joining', (select coalesce(jsonb_object_agg(k, n), '{}') from (select join_policy k, count(*) n from live group by 1) q),
      'size', (select jsonb_build_object('s0', count(*) filter (where c <= 5), 's1', count(*) filter (where c between 6 and 20), 's2', count(*) filter (where c between 21 and 50),
                 's3', count(*) filter (where c between 51 and 100), 's4', count(*) filter (where c > 100)) from (select (select count(*) from mem m where m.set_id = s.id and m.status = 'active') c from live s) q),
      'decades', (select coalesce(jsonb_agg(jsonb_build_object('k', k, 'n', n, 'm', m) order by k), '[]') from (select (graduation_year / 10) * 10 k, count(*) n, sum((select count(*) from mem m where m.set_id = s.id and m.status = 'active')) m from live s group by 1) q),
      'how_joined', (select jsonb_build_object('invite', count(*) filter (where invite_id is not null), 'other', count(*) filter (where invite_id is null)) from mem where status = 'active'),
      'invites', (select jsonb_build_object('created', count(*), 'live', count(*) filter (where revoked_at is null and (expires_at is null or expires_at > v_now)), 'used', coalesce(sum(use_count), 0)) from invites)),
    'schools', jsonb_build_object(
      'types', (select coalesce(jsonb_agg(jsonb_build_object('k', k, 'n', n, 'w', w) order by n desc), '[]') from (select i.type::text k, count(*) n, count(*) filter (where exists (select 1 from live s where s.institution_id = i.id)) w from institutions i where is_active group by 1) q),
      'states', (select coalesce(jsonb_agg(jsonb_build_object('k', k, 'n', n) order by n desc, k), '[]') from (select coalesce(nullif(btrim(state), ''), '') k, count(*) n from institutions where is_active group by 1) q),
      'details', (select jsonb_build_object('all', count(*), 'crest', count(*) filter (where logo_url is not null), 'motto', count(*) filter (where nullif(btrim(motto), '') is not null),
                 'founded', count(*) filter (where founded_year is not null), 'website', count(*) filter (where nullif(btrim(website), '') is not null),
                 'city', count(*) filter (where nullif(btrim(city), '') is not null),
                 'houses', count(*) filter (where exists (select 1 from institution_houses h where h.institution_id = i.id)),
                 'hostels', count(*) filter (where exists (select 1 from institution_hostels h where h.institution_id = i.id)),
                 'departments', count(*) filter (where exists (select 1 from institution_departments h where h.institution_id = i.id))) from institutions i where is_active),
      'suggestions', (select jsonb_build_object('waiting', count(*) filter (where status = 'pending'), 'added', count(*) filter (where status = 'verified'), 'declined', count(*) filter (where status = 'rejected')) from school_recommendations)),
    'usage', jsonb_build_object(
      'features', (select coalesce(jsonb_agg(jsonb_build_object('k', k, 'n', n, 'p', p, 'b', b) order by n desc, k), '[]') from (select kind k, count(*) filter (where at >= v_from) n, count(distinct user_id) filter (where at >= v_from) p, count(*) filter (where at < v_from) b from act group by 1) q),
      'hours', (select jsonb_agg(coalesce(n, 0) order by h) from generate_series(0, 23) h left join (select extract(hour from at at time zone tz)::int hh, count(*) n from act where at >= v_from group by 1) q on q.hh = h),
      'weekdays', (select jsonb_agg(coalesce(n, 0) order by d) from generate_series(1, 7) d left join (select extract(isodow from at at time zone tz)::int dd, count(*) n from act where at >= v_from group by 1) q on q.dd = d),
      'content', jsonb_build_object('groups', (select count(*) from groups where archived_at is null), 'channels', (select count(*) from channels where archived_at is null), 'events', (select count(*) from events),
        'polls', (select count(*) from polls), 'quizzes', (select count(*) from quizzes), 'announcements', (select count(*) from announcements), 'documents', (select count(*) from documents),
        'photos', (select count(*) from album_media), 'projects', (select count(*) from projects), 'elections', (select count(*) from elections))),
    'money', jsonb_build_object(
      'currencies', (select coalesce(jsonb_agg(c order by (c->>'total')::numeric desc), '[]') from (
        select jsonb_build_object('currency', cur, 'total', (select coalesce(sum(amount), 0) from pay where currency = cur), 'payments', (select count(*) from pay where currency = cur),
          'waiting', (select count(*) from payments where currency = cur and status::text in ('pending', 'submitted')),
          'now', (select coalesce(sum(amount), 0) from pay where currency = cur and at >= v_from), 'before', (select coalesce(sum(amount), 0) from pay where currency = cur and at >= v_prev and at < v_from),
          'due', (select coalesce(sum(a.amount_due), 0) from dues_assignments a join dues d on d.id = a.dues_id where d.currency = cur and a.status::text <> 'waived'),
          'paid', (select coalesce(sum(least(a.amount_paid, a.amount_due)), 0) from dues_assignments a join dues d on d.id = a.dues_id where d.currency = cur and a.status::text <> 'waived'),
          'series', (select jsonb_agg((select coalesce(sum(amount), 0) from pay where currency = cur and at >= f and at < t) order by lo) from bk),
          'methods', (select coalesce(jsonb_agg(jsonb_build_object('k', k, 'n', n) order by n desc), '[]') from (select method::text k, sum(amount) n from pay where currency = cur group by 1) q)) c
        from (select currency cur from payments union select currency from dues) k) z)),
    'app', jsonb_build_object(
      'installs', jsonb_build_object('prompt_shown', (select count(distinct user_id) from app_install_events where event = 'prompt_shown'), 'prompt_opened', (select count(distinct user_id) from app_install_events where event = 'prompt_opened'),
        'installed', (select count(distinct user_id) from app_install_events where event in ('installed', 'opened_installed')), 'opened', (select count(distinct user_id) from app_install_events where event = 'opened_installed')),
      'push_people', (select count(distinct user_id) from push_subscriptions),
      'devices', (select coalesce(jsonb_object_agg(k, n), '{}') from (select coalesce(nullif(os, ''), 'other') k, count(distinct user_id) n from app_install_events group by 1) q),
      'browsers', (select coalesce(jsonb_object_agg(k, n), '{}') from (select coalesce(nullif(browser, ''), 'other') k, count(distinct user_id) n from app_install_events group by 1) q),
      'notifications', (select jsonb_build_object('sent', count(*), 'read', count(*) filter (where read_at is not null)) from notifications where created_at >= v_from),
      'storage', (select coalesce(jsonb_agg(jsonb_build_object('k', k, 'files', c, 'bytes', s) order by s desc), '[]') from (select bucket_id k, count(*) c, coalesce(sum((metadata->>'size')::bigint), 0) s from storage.objects group by 1) q),
      'database_bytes', pg_database_size(current_database())),
    'waiting', jsonb_build_object(
      'verify', (select count(*) from set_verification_requests where status = 'pending'), 'schools', (select count(*) from school_recommendations where status = 'pending'),
      'reports', (select count(*) from set_reports where status = 'open'), 'deletions', (select count(*) from set_deletion_requests where status = 'pending'))
  ) into r;
  return r;
end $$;

-- One page of sets, or of schools, with their numbers.
create or replace function public.platform_analytics_sets(p_q text default '', p_sort text default 'members', p_desc boolean default true, p_limit int default 10, p_offset int default 0)
returns table (id uuid, name text, school text, status text, created_at timestamptz, members int, pending int, joined_30d int, active_7d int, actions_30d int, collected numeric, currency text, total bigint)
language plpgsql stable security definer set search_path = public, app as $$
#variable_conflict use_column
declare v_q text := '%' || replace(replace(replace(btrim(coalesce(p_q, '')), '\', '\\'), '%', '\%'), '_', '\_') || '%';
begin
  if not app.platform_can('numbers.view') then raise exception 'You don''t have access to the numbers.'; end if;
  return query
  with acc as materialized (select a.id, a.last_active from app.platform_accounts() a),
  act as materialized (select a.set_id, count(*)::int n from app.platform_actions(now() - interval '30 days', now()) a group by 1),
  mem as materialized (select m.set_id, count(*) filter (where m.status = 'active')::int act_n, count(*) filter (where m.status = 'pending')::int pend,
      count(*) filter (where m.status = 'active' and coalesce(m.joined_at, m.created_at) > now() - interval '30 days')::int j, count(*) filter (where m.status = 'active' and acc.last_active > now() - interval '7 days')::int a7
      from set_memberships m left join acc on acc.id = m.user_id group by 1),
  x as (select s.id, s.name::text as name, i.name::text as school, s.status::text as status, s.created_at, coalesce(mem.act_n, 0) as members, coalesce(mem.pend, 0) as pending, coalesce(mem.j, 0) as joined_30d,
      coalesce(mem.a7, 0) as active_7d, coalesce(act.n, 0) as actions_30d, (select coalesce(sum(p.amount), 0) from payments p where p.set_id = s.id and p.currency = s.currency and p.status::text in ('confirmed', 'partial')) as collected, s.currency::text as currency
      from sets s join institutions i on i.id = s.institution_id left join mem on mem.set_id = s.id left join act on act.set_id = s.id
      where s.archived_at is null and (i.name ilike v_q or coalesce(i.short_name, '') ilike v_q or s.name ilike v_q)),
  y as (select x.*, case p_sort when 'pending' then x.pending when 'joined_30d' then x.joined_30d when 'active_7d' then x.active_7d when 'actions_30d' then x.actions_30d when 'collected' then x.collected when 'created_at' then extract(epoch from x.created_at) else x.members end as k from x)
  select y.id, y.name, y.school, y.status, y.created_at, y.members, y.pending, y.joined_30d, y.active_7d, y.actions_30d, y.collected, y.currency, count(*) over ()
    from y order by case when p_sort = 'name' and not p_desc then y.school end asc, case when p_sort = 'name' and p_desc then y.school end desc,
      case when p_sort <> 'name' and p_desc then y.k end desc, case when p_sort <> 'name' and not p_desc then y.k end asc, y.school, y.name, y.id
   limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0);
end $$;

create or replace function public.platform_analytics_schools(p_q text default '', p_sort text default 'members', p_desc boolean default true, p_limit int default 10, p_offset int default 0)
returns table (id uuid, name text, type text, place text, is_active boolean, sets int, members int, active_7d int, details int, total bigint)
language plpgsql stable security definer set search_path = public, app as $$
#variable_conflict use_column
declare v_q text := '%' || replace(replace(replace(btrim(coalesce(p_q, '')), '\', '\\'), '%', '\%'), '_', '\_') || '%';
begin
  if not app.platform_can('numbers.view') then raise exception 'You don''t have access to the numbers.'; end if;
  return query
  with acc as materialized (select a.id, a.last_active from app.platform_accounts() a),
  c as materialized (select s.institution_id, count(distinct s.id)::int st, count(distinct m.user_id)::int mb, count(distinct m.user_id) filter (where acc.last_active > now() - interval '7 days')::int a7
      from sets s left join set_memberships m on m.set_id = s.id and m.status = 'active' left join acc on acc.id = m.user_id where s.archived_at is null group by 1),
  x as (select i.id, i.name::text as name, i.type::text as type, concat_ws(', ', nullif(btrim(i.city), ''), nullif(btrim(i.state), '')) as place, i.is_active, coalesce(c.st, 0) as sets, coalesce(c.mb, 0) as members, coalesce(c.a7, 0) as active_7d,
      -- Out of 5: crest, motto, year founded, website, town.
      (i.logo_url is not null)::int + (nullif(btrim(i.motto), '') is not null)::int + (i.founded_year is not null)::int + (nullif(btrim(i.website), '') is not null)::int + (nullif(btrim(i.city), '') is not null)::int as details
      from institutions i left join c on c.institution_id = i.id
      where i.name ilike v_q or coalesce(i.short_name, '') ilike v_q or coalesce(i.city, '') ilike v_q or coalesce(i.state, '') ilike v_q),
  y as (select x.*, case p_sort when 'sets' then x.sets when 'active_7d' then x.active_7d when 'details' then x.details else x.members end as k from x)
  select y.id, y.name, y.type, y.place, y.is_active, y.sets, y.members, y.active_7d, y.details, count(*) over ()
    from y order by case when p_sort = 'name' and not p_desc then y.name end asc, case when p_sort = 'name' and p_desc then y.name end desc,
      case when p_sort <> 'name' and p_desc then y.k end desc, case when p_sort <> 'name' and not p_desc then y.k end asc, y.name, y.id
   limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0);
end $$;

revoke execute on function public.platform_analytics(text), public.platform_analytics_sets(text, text, boolean, int, int), public.platform_analytics_schools(text, text, boolean, int, int) from public, anon;
grant execute on function public.platform_analytics(text), public.platform_analytics_sets(text, text, boolean, int, int), public.platform_analytics_schools(text, text, boolean, int, int) to authenticated;
