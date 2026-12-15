-- 0095: you can't react to a card you sent.
drop policy if exists card_reactions_insert on public.card_reactions;
create policy card_reactions_insert on public.card_reactions for insert to authenticated
  with check (
    membership_id = app.membership_id(set_id)
    and exists (select 1 from public.greeting_cards g
                 where g.id = card_id and g.set_id = card_reactions.set_id
                   and g.sender_membership_id <> card_reactions.membership_id));
