-- 0042: last sign-in / last active times for the Manage members table.
--
-- Sign-in times live in auth.users and auth.sessions, which the browser
-- cannot read. This function returns them only to people who can open
-- Manage members in that set (approve, remove, suspend or edit profiles).
--   last_sign_in_at: the last time they typed a password or used Google.
--   last_active_at:  the latest of that and their last session refresh,
--                    which happens while they use the app and stay signed in.

create or replace function public.member_last_active(p_set uuid)
returns table (membership_id uuid, last_sign_in_at timestamptz, last_active_at timestamptz)
language sql stable security definer set search_path = public, app, auth as $$
  select m.id,
         u.last_sign_in_at,
         greatest(u.last_sign_in_at, s.last_session) as last_active_at
    from set_memberships m
    join auth.users u on u.id = m.user_id
    left join lateral (
      select max(greatest(se.updated_at, se.refreshed_at at time zone 'UTC', se.created_at)) as last_session
        from auth.sessions se
       where se.user_id = m.user_id
    ) s on true
   where m.set_id = p_set
     and app.is_set_member(p_set)
     and (
       app.has_perm(p_set, 'members.approve')
       or app.has_perm(p_set, 'members.remove')
       or app.has_perm(p_set, 'members.suspend')
       or app.has_perm(p_set, 'members.edit_profile')
     );
$$;

revoke all on function public.member_last_active(uuid) from public, anon;
grant execute on function public.member_last_active(uuid) to authenticated;
