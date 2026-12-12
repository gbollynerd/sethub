-- set_memberships uses column-level grants, so the seen key isn't readable
-- directly (and shouldn't be: it's a sign-in timestamp). Read only your own.
create or replace function public.my_invite_prompt_seen(p_set uuid)
returns text language sql stable security definer set search_path = public, app as $$
  select invite_prompt_seen_key from set_memberships where set_id = p_set and user_id = auth.uid() limit 1;
$$;
grant execute on function public.my_invite_prompt_seen(uuid) to authenticated;
