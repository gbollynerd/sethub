-- ============================================================================
-- SetHub — 0034 MEMBER SHARING LINK
-- Admins can approve one invite link that every member may share (e.g. on
-- WhatsApp). Members can't read the invites table, so this returns just that
-- one approved link, only while sharing is switched on and the link is valid.
--   sets.settings.memberInvites = { "enabled": bool, "inviteId": uuid, "promptOnLogin": bool }
-- ============================================================================
create or replace function member_share_invite(p_set uuid)
returns jsonb language plpgsql stable security definer set search_path = public, app as $$
declare cfg jsonb; i invites;
begin
  if not app.is_set_member(p_set) then return null; end if;
  select settings->'memberInvites' into cfg from sets where id = p_set;
  if cfg is null or coalesce((cfg->>'enabled')::boolean, false) = false then return null; end if;
  if nullif(cfg->>'inviteId', '') is null then return null; end if;

  select * into i from invites
   where id = (cfg->>'inviteId')::uuid and set_id = p_set and department_id is null;
  if not found or i.revoked_at is not null
     or (i.expires_at is not null and i.expires_at <= now())
     or (i.max_uses is not null and i.use_count >= i.max_uses) then
    return null;
  end if;

  return jsonb_build_object(
    'token', i.token, 'code', i.code, 'auto_approve', i.auto_approve,
    'prompt_on_login', coalesce((cfg->>'promptOnLogin')::boolean, false));
end $$;

grant execute on function member_share_invite(uuid) to authenticated;
