-- 0045: members customise their profile page.
--
-- 1. Cover: profiles.cover_style picks a pattern ('photo' uses cover_url).
-- 2. Cards: set_memberships.card_wall ('everyone' | 'me') decides who sees
--    the cards sent to that member; enforced by the greeting_cards select
--    policy. pinned_card_id pins one of their own cards to the top.
-- 3. Sections: set_memberships.profile_layout = { order: [...], hidden: [...] }.
-- 4. Featured: set_memberships.featured = { kind: business|project|photo, id }.
--    Only the member can change these four fields.
-- 5. Privacy: profile_visibility(membership) says which fields the viewer may
--    see, from the member's existing profile_privacy settings.

alter table profiles add column if not exists cover_style text;

alter table set_memberships add column if not exists card_wall text not null default 'everyone';
alter table set_memberships drop constraint if exists set_memberships_card_wall_check;
alter table set_memberships add constraint set_memberships_card_wall_check check (card_wall in ('everyone', 'me'));
alter table set_memberships add column if not exists pinned_card_id uuid references greeting_cards(id) on delete set null;
alter table set_memberships add column if not exists profile_layout jsonb not null default '{}'::jsonb;
alter table set_memberships add column if not exists featured jsonb;

-- set_memberships uses column grants: new columns need them explicitly.
grant select (card_wall, pinned_card_id, profile_layout, featured) on set_memberships to authenticated;
grant update (card_wall, pinned_card_id, profile_layout, featured) on set_memberships to authenticated;
grant select (cover_style), update (cover_style) on profiles to authenticated;

create or replace function app.guard_profile_page()
returns trigger language plpgsql set search_path = public, app as $$
begin
  if current_user = 'authenticated'
     and (new.card_wall is distinct from old.card_wall
          or new.pinned_card_id is distinct from old.pinned_card_id
          or new.profile_layout is distinct from old.profile_layout
          or new.featured is distinct from old.featured)
     and auth.uid() is distinct from old.user_id then
    raise exception 'Only the member can change their profile page.';
  end if;
  if new.pinned_card_id is not null and new.pinned_card_id is distinct from old.pinned_card_id
     and not exists (select 1 from greeting_cards c
                      where c.id = new.pinned_card_id and c.recipient_membership_id = new.id) then
    raise exception 'You can only pin a card that was sent to you.';
  end if;
  if new.featured is not null and new.featured is distinct from old.featured
     and coalesce(new.featured->>'kind', '') not in ('business', 'project', 'photo') then
    raise exception 'Choose a business, project or photo to feature.';
  end if;
  return new;
end $$;

drop trigger if exists trg_guard_profile_page on set_memberships;
create trigger trg_guard_profile_page before update on set_memberships
  for each row execute function app.guard_profile_page();

-- Cards: everyone in the set, unless the recipient chose "only me". The
-- sender, the recipient and moderators always see a card.
drop policy if exists greeting_cards_select on greeting_cards;
create policy greeting_cards_select on greeting_cards for select to authenticated
  using (
    app.is_set_member(set_id) and (
      sender_membership_id = app.membership_id(set_id)
      or recipient_membership_id = app.membership_id(set_id)
      or app.has_perm(set_id, 'messages.moderate')
      or coalesce((select r.card_wall from set_memberships r where r.id = recipient_membership_id), 'everyone') = 'everyone'
    )
  );

-- Can the viewer see a field set to this privacy level?
create or replace function app.privacy_allows(p_level text, p_set uuid, p_owner uuid, p_owner_membership uuid)
returns boolean language sql stable security definer set search_path = public, app as $$
  select p_owner = auth.uid()
      or p_level in ('public', 'set_members')
      or (p_level = 'admins' and app.is_set_admin(p_set))
      or (p_level = 'department' and exists (
            select 1 from department_memberships a
              join department_memberships b on b.department_id = a.department_id
             where a.membership_id = p_owner_membership and a.status = 'active'
               and b.membership_id = app.membership_id(p_set) and b.status = 'active'))
      or (p_level = 'groups' and exists (
            select 1 from group_members a
              join group_members b on b.group_id = a.group_id
             where a.membership_id = p_owner_membership and a.status = 'active'
               and b.membership_id = app.membership_id(p_set) and b.status = 'active'));
$$;

-- Which profile fields the viewer may see for this member.
create or replace function public.profile_visibility(p_membership uuid)
returns jsonb language sql stable security definer set search_path = public, app as $$
  select jsonb_build_object(
    'employment', app.privacy_allows(coalesce(pp.employment::text, 'set_members'), m.set_id, m.user_id, m.id),
    'location',   app.privacy_allows(coalesce(pp.location::text, 'set_members'), m.set_id, m.user_id, m.id),
    'house',      app.privacy_allows(coalesce(pp.house::text, 'set_members'), m.set_id, m.user_id, m.id),
    'hostel',     app.privacy_allows(coalesce(pp.hostel::text, 'set_members'), m.set_id, m.user_id, m.id),
    'business',   app.privacy_allows(coalesce(pp.business::text, 'public'), m.set_id, m.user_id, m.id)
  )
  from set_memberships m
  left join profile_privacy pp on pp.user_id = m.user_id
  where m.id = p_membership and app.is_set_member(m.set_id);
$$;
revoke all on function public.profile_visibility(uuid) from public, anon;
grant execute on function public.profile_visibility(uuid) to authenticated;
