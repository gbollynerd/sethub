-- ============================================================================
-- SetHub — 0028 BIRTHDAYS & GREETING CARDS
--
-- * set_birthdays(set, window_days): upcoming birthdays in a set — day and
--   month only (never the year), honouring profile_privacy.date_of_birth.
-- * greeting_cards: members send each other cards (birthday, congratulations,
--   welcome, thank you, get well, anniversary). Scoped to a set.
-- * celebrate_birthdays_today(set): idempotent "it's X's birthday" fan-out.
--   The dashboard calls it; the first visit of the day (Lagos time) sends the
--   notifications, every later call is a no-op. No cron needed.
-- ============================================================================

create or replace function app.lagos_today()
returns date language sql stable as $$
  select (now() at time zone 'Africa/Lagos')::date;
$$;

create or replace function app.birthday_in_year(p_dob date, p_year int)
returns date language sql immutable as $$
  select make_date(
    p_year,
    extract(month from p_dob)::int,
    case when extract(month from p_dob) = 2 and extract(day from p_dob) = 29
              and not ((p_year % 4 = 0 and p_year % 100 <> 0) or p_year % 400 = 0)
         then 28 else extract(day from p_dob)::int end);
$$;

create or replace function app.next_birthday(p_dob date, p_today date)
returns date language sql immutable as $$
  select case
    when app.birthday_in_year(p_dob, extract(year from p_today)::int) >= p_today
      then app.birthday_in_year(p_dob, extract(year from p_today)::int)
    else app.birthday_in_year(p_dob, extract(year from p_today)::int + 1) end;
$$;

-- Can p_viewer see p_owner's birthday inside p_set?
create or replace function app.birthday_visible(p_owner uuid, p_set uuid, p_viewer uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public, app as $$
  select p_owner = p_viewer
      or coalesce((select pp.date_of_birth from profile_privacy pp where pp.user_id = p_owner), 'set_members')
           in ('public', 'set_members')
      or (coalesce((select pp.date_of_birth from profile_privacy pp where pp.user_id = p_owner), 'set_members') = 'admins'
          and p_viewer is not null and app.is_set_admin(p_set, p_viewer));
$$;

-- ------------------------------------------------------------ cards ------
create table if not exists greeting_cards (
  id                      uuid primary key default gen_random_uuid(),
  set_id                  uuid not null references sets(id) on delete cascade,
  recipient_membership_id uuid not null references set_memberships(id) on delete cascade,
  sender_membership_id    uuid not null references set_memberships(id) on delete cascade,
  occasion                text not null default 'birthday'
                          check (occasion in ('birthday','congratulations','welcome','thank_you','get_well','anniversary','other')),
  occasion_year           int not null default extract(year from (now() at time zone 'Africa/Lagos'))::int,
  design                  text not null default 'confetti' check (char_length(design) <= 40),
  message                 text not null check (char_length(trim(message)) between 1 and 600),
  created_at              timestamptz not null default now()
);
create index if not exists greeting_cards_recipient_idx on greeting_cards (recipient_membership_id, created_at desc);
create index if not exists greeting_cards_set_idx on greeting_cards (set_id, created_at desc);

alter table greeting_cards enable row level security;

drop policy if exists greeting_cards_select on greeting_cards;
create policy greeting_cards_select on greeting_cards for select
  using (app.is_set_member(set_id));

drop policy if exists greeting_cards_insert on greeting_cards;
create policy greeting_cards_insert on greeting_cards for insert
  with check (
    sender_membership_id = app.membership_id(set_id)
    and exists (select 1 from set_memberships r
                 where r.id = recipient_membership_id and r.set_id = greeting_cards.set_id
                   and r.status = 'active'));

-- Sender can take a card back; recipient can remove one from their wall;
-- moderators can remove anything.
drop policy if exists greeting_cards_delete on greeting_cards;
create policy greeting_cards_delete on greeting_cards for delete
  using (
    sender_membership_id = app.membership_id(set_id)
    or recipient_membership_id = app.membership_id(set_id)
    or app.has_perm(set_id, 'messages.moderate'));

grant select, insert, delete on greeting_cards to authenticated;

create or replace function set_birthdays(p_set uuid, p_days int default 31)
returns table (
  membership_id uuid, user_id uuid, name text, nickname text, avatar_url text,
  birth_month int, birth_day int, next_date date, days_until int, is_today boolean,
  cards_this_year int)
language sql stable security definer set search_path = public, app as $$
  with t as (select app.lagos_today() as today)
  select m.id, m.user_id, coalesce(p.display_name, 'Member'), m.nickname, p.avatar_url,
         extract(month from p.date_of_birth)::int, extract(day from p.date_of_birth)::int,
         app.next_birthday(p.date_of_birth, t.today),
         (app.next_birthday(p.date_of_birth, t.today) - t.today)::int,
         app.next_birthday(p.date_of_birth, t.today) = t.today,
         (select count(*)::int from greeting_cards gc
           where gc.recipient_membership_id = m.id and gc.occasion = 'birthday'
             and gc.occasion_year = extract(year from app.next_birthday(p.date_of_birth, t.today))::int)
    from t, set_memberships m
    join profiles p on p.id = m.user_id
   where app.is_set_member(p_set)
     and m.set_id = p_set and m.status = 'active'
     and p.date_of_birth is not null
     and app.birthday_visible(m.user_id, p_set)
     and (app.next_birthday(p.date_of_birth, t.today) - t.today) <= greatest(coalesce(p_days, 31), 0)
   order by 9, 3;
$$;

create or replace function app.trg_notify_greeting_card()
returns trigger language plpgsql security definer set search_path = public, app, extensions as $$
declare v_to uuid; v_from uuid; v_from_name text; v_label text;
begin
  begin
    select user_id into v_to from set_memberships where id = new.recipient_membership_id;
    select m.user_id, coalesce(p.first_name, p.display_name, 'A classmate')
      into v_from, v_from_name
      from set_memberships m join profiles p on p.id = m.user_id where m.id = new.sender_membership_id;
    v_label := case new.occasion
      when 'birthday' then 'a birthday card'
      when 'congratulations' then 'a congratulations card'
      when 'welcome' then 'a welcome card'
      when 'thank_you' then 'a thank-you card'
      when 'get_well' then 'a get-well card'
      when 'anniversary' then 'an anniversary card'
      else 'a card' end;
    perform app.notify_user(
      v_to, new.set_id, null, 'card.received',
      v_from_name || ' sent you ' || v_label,
      left(new.message, 140),
      '/s/' || new.set_id::text || '/people/' || new.recipient_membership_id::text || '#cards',
      'heart', 'normal', v_from, 'greeting_cards', new.id, 'messages');
  exception when others then
    raise warning 'trg_notify_greeting_card failed: %', sqlerrm;
  end;
  return null;
end $$;

drop trigger if exists trg_notify_greeting_card on greeting_cards;
create trigger trg_notify_greeting_card after insert on greeting_cards
  for each row execute function app.trg_notify_greeting_card();

-- ------------------------------------------------- daily celebration -----
create table if not exists birthday_celebrations (
  set_id         uuid not null references sets(id) on delete cascade,
  membership_id  uuid not null references set_memberships(id) on delete cascade,
  celebrated_on  date not null,
  created_at     timestamptz not null default now(),
  primary key (set_id, membership_id, celebrated_on)
);
alter table birthday_celebrations enable row level security;
drop policy if exists birthday_celebrations_select on birthday_celebrations;
create policy birthday_celebrations_select on birthday_celebrations for select
  using (app.is_set_member(set_id));

create or replace function celebrate_birthdays_today(p_set uuid)
returns int language plpgsql security definer set search_path = public, app, extensions as $$
declare r record; v_today date := app.lagos_today(); n int := 0; v_first text;
begin
  if not app.is_set_member(p_set) then return 0; end if;

  for r in
    select m.id as membership_id, m.user_id, p.first_name, coalesce(p.display_name, 'A classmate') as name
      from set_memberships m join profiles p on p.id = m.user_id
     where m.set_id = p_set and m.status = 'active' and p.date_of_birth is not null
       and app.next_birthday(p.date_of_birth, v_today) = v_today
       -- only broadcast birthdays every member is allowed to see
       and coalesce((select pp.date_of_birth from profile_privacy pp where pp.user_id = m.user_id), 'set_members')
             in ('public', 'set_members')
  loop
    insert into birthday_celebrations (set_id, membership_id, celebrated_on)
    values (p_set, r.membership_id, v_today)
    on conflict do nothing;
    if not found then continue; end if;
    n := n + 1;
    v_first := coalesce(r.first_name, r.name);

    -- Everyone else in the set
    perform app.notify_set_members(
      p_set, null, 'birthday.today',
      'It''s ' || r.name || '''s birthday today',
      'Send ' || v_first || ' a card and make their day.',
      '/s/' || p_set::text || '/people/' || r.membership_id::text || '#cards',
      'heart', 'normal', r.user_id, 'set_memberships', r.membership_id, 'messages');

    -- The celebrant
    perform app.notify_user(
      r.user_id, p_set, null, 'birthday.you',
      'Happy birthday, ' || v_first || '!',
      'Your classmates are celebrating you today. See your cards.',
      '/s/' || p_set::text || '/people/' || r.membership_id::text || '#cards',
      'heart', 'high', null, 'set_memberships', r.membership_id, null);

    insert into activity_feed (set_id, actor_id, verb, object_type, object_id, object_label, href, icon)
    values (p_set, r.user_id, 'is celebrating a birthday today', 'membership', r.membership_id, null,
            '/s/' || p_set::text || '/people/' || r.membership_id::text, 'heart');
  end loop;

  return n;
end $$;

grant execute on function set_birthdays(uuid, int) to authenticated;
grant execute on function celebrate_birthdays_today(uuid) to authenticated;
