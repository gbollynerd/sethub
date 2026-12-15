-- 0092: emoji reactions on greeting cards. Anyone who can see a card can
-- react; the card's sender is notified with a link straight to the card.

create table if not exists public.card_reactions (
  id            uuid primary key default gen_random_uuid(),
  card_id       uuid not null references public.greeting_cards(id) on delete cascade,
  set_id        uuid not null references public.sets(id) on delete cascade,
  membership_id uuid not null references public.set_memberships(id) on delete cascade,
  emoji         text not null check (char_length(emoji) between 1 and 16),
  created_at    timestamptz not null default now(),
  unique (card_id, membership_id, emoji)
);
create index if not exists card_reactions_card_idx on public.card_reactions (card_id);

alter table public.card_reactions enable row level security;
revoke all on public.card_reactions from anon;
grant select, insert, delete on public.card_reactions to authenticated;

-- Visible when the card is (greeting_cards' own policy decides that).
drop policy if exists card_reactions_select on public.card_reactions;
create policy card_reactions_select on public.card_reactions for select to authenticated
  using (exists (select 1 from public.greeting_cards g where g.id = card_id));

drop policy if exists card_reactions_insert on public.card_reactions;
create policy card_reactions_insert on public.card_reactions for insert to authenticated
  with check (
    membership_id = app.membership_id(set_id)
    and exists (select 1 from public.greeting_cards g where g.id = card_id and g.set_id = card_reactions.set_id));

drop policy if exists card_reactions_delete on public.card_reactions;
create policy card_reactions_delete on public.card_reactions for delete to authenticated
  using (membership_id = app.membership_id(set_id));

create or replace function app.trg_notify_card_reaction()
returns trigger language plpgsql security definer set search_path = public, app, extensions as $$
declare
  v_card record; v_sender uuid; v_actor uuid; v_name text; v_label text;
begin
  begin
    select * into v_card from greeting_cards where id = new.card_id;
    select user_id into v_sender from set_memberships where id = v_card.sender_membership_id;
    select m.user_id, coalesce(p.first_name, p.display_name, 'A classmate')
      into v_actor, v_name
      from set_memberships m join profiles p on p.id = m.user_id where m.id = new.membership_id;
    v_label := case v_card.occasion
      when 'birthday' then 'birthday card'
      when 'congratulations' then 'congratulations card'
      when 'welcome' then 'welcome card'
      when 'thank_you' then 'thank-you card'
      when 'get_well' then 'get-well card'
      when 'anniversary' then 'anniversary card'
      else 'card' end;
    -- notify_user skips the sender reacting to their own card.
    perform app.notify_user(
      v_sender, new.set_id, null, 'card.reaction',
      v_name || ' reacted ' || new.emoji || ' to your ' || v_label,
      left(v_card.message, 140),
      '/s/' || new.set_id::text || '/people/' || v_card.recipient_membership_id::text || '#card-' || v_card.id::text,
      'heart', 'normal', v_actor, 'greeting_cards', v_card.id, 'messages');
  exception when others then
    raise warning 'trg_notify_card_reaction failed: %', sqlerrm;
  end;
  return null;
end $$;

drop trigger if exists trg_notify_card_reaction on public.card_reactions;
create trigger trg_notify_card_reaction after insert on public.card_reactions
  for each row execute function app.trg_notify_card_reaction();
