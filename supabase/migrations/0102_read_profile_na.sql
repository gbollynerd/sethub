-- 0102: 0099 added set_memberships.profile_na, but this table grants reads column
-- by column (0038), so every query naming it was refused. "My profile in this
-- set" opened empty, and saving it empty would have cleared the member's details.
grant select (profile_na) on public.set_memberships to authenticated;
