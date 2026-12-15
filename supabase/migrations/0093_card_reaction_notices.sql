-- 0093: card reaction notifications that behave.
--  * Wait ~30s: a reaction is only announced if it's still there 30 seconds
--    later, so tap-and-untap sends nothing. A job every 10 seconds sends
--    the ones that are due (so 30–40s after the tap).
--  * Untap takes it back: removing a reaction deletes the notification it
--    caused, so the sender's list and badge go back to how they were.
--  * No repeats: the same person, card and emoji notifies at most once per
--    24 hours, even after untapping and tapping again.

alter table public.card_reactions
  add column if not exists notified_at timestamptz,
  add column if not exists notification_id uuid;

-- Memory that outlives a removed reaction, for the 24-hour rule.
create table if not exists public.card_reaction_notices (
  card_id       uuid not null references public.greeting_cards(id) on delete cascade,
  membership_id uuid not null references public.set_memberships(id) on delete cascade,
  emoji         text not null,
  notified_at   timestamptz not null,
  primary key (card_id, membership_id, emoji)
);
alter table public.card_reaction_notices enable row level security;
revoke all on public.card_reaction_notices from anon, authenticated;

-- No notification at the moment of the tap any more.
drop trigger if exists trg_notify_card_reaction on public.card_reactions;

create or replace function app.flush_card_reactions()
returns integer language plpgsql security definer set search_path = public, app, extensions as $$
declare
  r record; v_card record; v_sender uuid; v_actor uuid; v_name text; v_label text;
  v_note uuid; v_sent int := 0;
begin
  for r in
    select * from card_reactions
     where notified_at is null and created_at <= now() - interval '30 seconds'
     order by created_at
     limit 200
     for update skip locked
  loop
    begin
      -- Same person, card and emoji already announced in the last day: stay quiet.
      if exists (select 1 from card_reaction_notices n
                  where n.card_id = r.card_id and n.membership_id = r.membership_id and n.emoji = r.emoji
                    and n.notified_at > now() - interval '24 hours') then
        update card_reactions set notified_at = now() where id = r.id;
        continue;
      end if;

      select * into v_card from greeting_cards where id = r.card_id;
      select user_id into v_sender from set_memberships where id = v_card.sender_membership_id;
      select m.user_id, coalesce(p.first_name, p.display_name, 'A classmate')
        into v_actor, v_name
        from set_memberships m join profiles p on p.id = m.user_id where m.id = r.membership_id;
      v_label := case v_card.occasion
        when 'birthday' then 'birthday card'
        when 'congratulations' then 'congratulations card'
        when 'welcome' then 'welcome card'
        when 'thank_you' then 'thank-you card'
        when 'get_well' then 'get-well card'
        when 'anniversary' then 'anniversary card'
        else 'card' end;

      v_note := null;
      if v_sender is not null and v_sender is distinct from v_actor then
        perform app.notify_user(
          v_sender, r.set_id, null, 'card.reaction',
          v_name || ' reacted ' || r.emoji || ' to your ' || v_label,
          left(v_card.message, 140),
          '/s/' || r.set_id::text || '/people/' || v_card.recipient_membership_id::text || '#card-' || v_card.id::text,
          'heart', 'normal', v_actor, 'greeting_cards', v_card.id, 'messages');
        select id into v_note from notifications
         where user_id = v_sender and kind = 'card.reaction' and source_id = v_card.id
           and actor_id = v_actor and created_at = now()
         order by created_at desc limit 1;
        if v_note is not null then v_sent := v_sent + 1; end if;
      end if;

      update card_reactions set notified_at = now(), notification_id = v_note where id = r.id;
      insert into card_reaction_notices (card_id, membership_id, emoji, notified_at)
      values (r.card_id, r.membership_id, r.emoji, now())
      on conflict (card_id, membership_id, emoji) do update set notified_at = excluded.notified_at;
    exception when others then
      raise warning 'flush_card_reactions failed for %: %', r.id, sqlerrm;
    end;
  end loop;
  return v_sent;
end $$;

-- Untap: take back the notification it caused.
create or replace function app.trg_card_reaction_removed()
returns trigger language plpgsql security definer set search_path = public, app as $$
begin
  if old.notification_id is not null then
    delete from notifications where id = old.notification_id;
  end if;
  return null;
end $$;

drop trigger if exists trg_card_reaction_removed on public.card_reactions;
create trigger trg_card_reaction_removed after delete on public.card_reactions
  for each row execute function app.trg_card_reaction_removed();

-- Reactions from before this change were already announced at tap time.
update public.card_reactions set notified_at = coalesce(notified_at, created_at);

select cron.unschedule('sethub-card-reactions') where exists (select 1 from cron.job where jobname = 'sethub-card-reactions');
select cron.schedule('sethub-card-reactions', '10 seconds',
  $$select app.flush_card_reactions() where exists (select 1 from public.card_reactions where notified_at is null)$$);
