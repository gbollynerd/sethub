-- ============================================================================
-- 0037 — SetHub admins verify sets directly
--
-- Any account in platform_admins can verify (or un-verify) any set from
-- /platform without waiting for the owner to submit a request or for
-- classmates to vouch. Vouches stay as optional supporting evidence.
-- Everyone else is refused by the database, whatever the page shows.
-- ============================================================================

create or replace function public.platform_set_verification(p_set uuid, p_verified boolean, p_note text default null)
returns void language plpgsql security definer set search_path = public, app as $$
declare v_owner uuid; v_note text := nullif(left(btrim(coalesce(p_note, '')), 1000), '');
begin
  if not app.is_platform_admin() then raise exception 'Only SetHub admins can verify sets.'; end if;
  if not p_verified and v_note is null then raise exception 'Add a note saying why verification is being removed.'; end if;

  update sets
     set status = case when p_verified then 'verified' else 'pending' end::verification_status,
         verified_at = case when p_verified then now() else null end,
         verified_by = case when p_verified then auth.uid() else null end,
         verification_note = v_note
   where id = p_set
  returning owner_id into v_owner;
  if not found then raise exception 'Set not found.'; end if;

  -- Close any open request so the queue stays tidy.
  update set_verification_requests
     set status = case when p_verified then 'approved' else 'rejected' end,
         reviewer_id = auth.uid(), reviewed_at = now(), review_note = v_note
   where set_id = p_set and status = 'pending';

  perform app.notify_user(
    v_owner, p_set, null, case when p_verified then 'set.verified' else 'set.verification_removed' end,
    case when p_verified then 'Your set is verified' else 'Your set''s verification was removed' end,
    case when p_verified then 'Dues and fundraising are now unlocked.' else coalesce(v_note, 'Contact SetHub for details.') end,
    '/s/' || p_set::text || '/settings/verification', 'shield', 'high', auth.uid(), 'sets', p_set, 'admin_actions');
end $$;

revoke all on function public.platform_set_verification(uuid, boolean, text) from public, anon;
grant execute on function public.platform_set_verification(uuid, boolean, text) to authenticated;
