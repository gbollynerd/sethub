-- 0096: one reaction per person per card. Tapping another emoji changes it;
-- tapping yours again removes it.
--  * Duplicates are cut to the person's latest reaction.
--  * Changing the emoji takes back any notification the old one caused and
--    starts the 30-second wait again for the new one (the 24-hour no-repeat
--    rule still applies per emoji).

delete from public.card_reactions r
 using public.card_reactions newer
 where newer.card_id = r.card_id and newer.membership_id = r.membership_id
   and (newer.created_at, newer.id) > (r.created_at, r.id);

alter table public.card_reactions drop constraint if exists card_reactions_card_id_membership_id_emoji_key;
alter table public.card_reactions drop constraint if exists card_reactions_one_per_person;
alter table public.card_reactions add constraint card_reactions_one_per_person unique (card_id, membership_id);

grant update (emoji) on public.card_reactions to authenticated;
drop policy if exists card_reactions_update on public.card_reactions;
create policy card_reactions_update on public.card_reactions for update to authenticated
  using (membership_id = app.membership_id(set_id))
  with check (membership_id = app.membership_id(set_id));

create or replace function app.trg_card_reaction_changed()
returns trigger language plpgsql security definer set search_path = public, app as $$
begin
  if new.emoji is distinct from old.emoji then
    if old.notification_id is not null then
      delete from notifications where id = old.notification_id;
    end if;
    new.notification_id := null;
    new.notified_at := null;
    new.created_at := now();
  end if;
  return new;
end $$;

drop trigger if exists trg_card_reaction_changed on public.card_reactions;
create trigger trg_card_reaction_changed before update of emoji on public.card_reactions
  for each row execute function app.trg_card_reaction_changed();
