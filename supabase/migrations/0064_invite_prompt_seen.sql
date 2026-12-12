-- Remember, per member and set, which sign-in the "Who's still missing?"
-- prompt was last shown for. Stored here rather than in the browser so it
-- works for people who decline optional cookies.
alter table public.set_memberships add column if not exists invite_prompt_seen_key text;

create or replace function public.mark_invite_prompt_seen(p_set uuid, p_key text)
returns void language plpgsql security definer set search_path = public, app as $$
begin
  if auth.uid() is null then return; end if;
  perform set_config('app.membership_rpc', 'on', true);
  update set_memberships set invite_prompt_seen_key = left(p_key, 64)
   where set_id = p_set and user_id = auth.uid();
end $$;

grant execute on function public.mark_invite_prompt_seen(uuid, text) to authenticated;
