-- ============================================================================
-- SetHub — 0032 HOUSES/HOSTELS ADMIN, WHATSAPP CONTACT, CALENDAR PREFS, SELF-EDIT GUARD
-- ============================================================================

-- ------------------------------------------------ houses & hostels -------
-- Houses/hostels belong to the institution. A set admin with settings.manage
-- at any active set of that institution may maintain the list.
create or replace function app.can_manage_institution(p_institution uuid, p_user uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public, app as $$
  select app.is_platform_admin(p_user) or exists (
    select 1 from sets s
     where s.institution_id = p_institution and s.archived_at is null
       and (app.is_set_owner(s.id, p_user) or app.has_perm(s.id, 'settings.manage', null, p_user)));
$$;

drop policy if exists institution_houses_set_admin on institution_houses;
create policy institution_houses_set_admin on institution_houses for all
  using (app.can_manage_institution(institution_id))
  with check (app.can_manage_institution(institution_id));

drop policy if exists institution_hostels_set_admin on institution_hostels;
create policy institution_hostels_set_admin on institution_hostels for all
  using (app.can_manage_institution(institution_id))
  with check (app.can_manage_institution(institution_id));

-- Turn the house / hostel fields on or off for the school.
create or replace function set_institution_features(p_set uuid, p_houses boolean, p_hostels boolean)
returns void language plpgsql security definer set search_path = public, app as $$
declare v_inst uuid;
begin
  select institution_id into v_inst from sets where id = p_set;
  if v_inst is null then raise exception 'set not found'; end if;
  if not app.can_manage_institution(v_inst) then raise exception 'not allowed'; end if;
  update institutions
     set has_houses = coalesce(p_houses, has_houses),
         has_hostels = coalesce(p_hostels, has_hostels)
   where id = v_inst;
end $$;
grant execute on function set_institution_features(uuid, boolean, boolean) to authenticated;

-- ------------------------------------------------------- WhatsApp -------
alter table profiles add column if not exists whatsapp text
  check (whatsapp is null or whatsapp ~ '^\+?[0-9 ()-]{7,20}$');
alter table profile_privacy add column if not exists whatsapp privacy_level not null default 'set_members';

-- The member's WhatsApp number (digits only, for wa.me) if the viewer may see it.
create or replace function member_whatsapp(p_membership uuid)
returns text language sql stable security definer set search_path = public, app as $$
  select regexp_replace(p.whatsapp, '[^0-9]', '', 'g')
    from set_memberships m
    join profiles p on p.id = m.user_id
   where m.id = p_membership and m.status = 'active'
     and p.whatsapp is not null
     and app.is_set_member(m.set_id)
     and (m.user_id = auth.uid()
          or coalesce((select pp.whatsapp from profile_privacy pp where pp.user_id = m.user_id), 'set_members')
               in ('public', 'set_members')
          or (coalesce((select pp.whatsapp from profile_privacy pp where pp.user_id = m.user_id), 'set_members') = 'admins'
              and app.is_set_admin(m.set_id)));
$$;
grant execute on function member_whatsapp(uuid) to authenticated;

-- ------------------------------------------------- calendar prefs -------
-- Per-member calendar layers and colours, e.g.
-- {"layers":{"event":{"on":true,"color":"#0898A0"},"birthday":{"on":true,"color":"#e0457b"}}}
alter table set_memberships add column if not exists calendar_prefs jsonb not null default '{}'::jsonb;

-- ------------------------------------------- self-edit guard (security) --
-- memberships_update_self lets a member update their own row; without this
-- guard they could set status back to 'active' after a suspension, or mark
-- themselves verified / founder. Members may still edit their set profile
-- fields, and may leave (status -> 'left').
create or replace function app.guard_membership_self_edit()
returns trigger language plpgsql security definer set search_path = public, app as $$
begin
  if auth.uid() is null or auth.uid() <> old.user_id then return new; end if;
  if current_setting('app.membership_rpc', true) = 'on' then return new; end if;
  if app.is_set_owner(old.set_id)
     or app.has_perm(old.set_id, 'members.approve')
     or app.has_perm(old.set_id, 'members.suspend') then
    return new;
  end if;

  if new.status is distinct from old.status and not (old.status = 'active' and new.status = 'left') then
    raise exception 'You cannot change your own membership status.';
  end if;
  if new.set_id is distinct from old.set_id or new.user_id is distinct from old.user_id
     or new.is_founder is distinct from old.is_founder
     or new.verification is distinct from old.verification
     or new.approved_by is distinct from old.approved_by
     or new.approved_at is distinct from old.approved_at then
    raise exception 'That field can only be changed by a set administrator.';
  end if;
  return new;
end $$;

drop trigger if exists trg_guard_membership_self_edit on set_memberships;
create trigger trg_guard_membership_self_edit before update on set_memberships
  for each row execute function app.guard_membership_self_edit();

-- join_set / redeem_invite are the sanctioned ways back in; flag them as trusted.
create or replace function redeem_invite(p_token text, p_profile jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = public, app, extensions as $$
declare
  i invites;
  v_existing set_memberships;
  v_membership uuid;
  v_status membership_status;
begin
  if auth.uid() is null then raise exception 'authentication required'; end if;
  -- Trusted path: lets app.guard_membership_self_edit allow the status change.
  perform set_config('app.membership_rpc', 'on', true);

  select * into i from invites
   where (token = p_token or code = upper(p_token)) for update;
  if not found then raise exception 'invite not found'; end if;
  if i.revoked_at is not null then raise exception 'this invite has been revoked'; end if;
  if i.expires_at is not null and i.expires_at <= now() then raise exception 'this invite has expired'; end if;
  if i.max_uses is not null and i.use_count >= i.max_uses then raise exception 'this invite has been fully used'; end if;

  select * into v_existing from set_memberships
   where set_id = i.set_id and user_id = auth.uid();

  if found and v_existing.status = 'suspended' then
    raise exception 'Your membership in this set is suspended. Please contact the set administrators.';
  end if;

  if found and v_existing.status in ('active', 'pending') then
    v_membership := v_existing.id;
  else
    -- New member, or someone returning after leaving / being declined / removed.
    -- A removed member always goes back through review.
    v_status := (case
                   when found and v_existing.status = 'removed' then 'pending'
                   when i.auto_approve then 'active'
                   else 'pending' end)::membership_status;

    insert into set_memberships (set_id, user_id, status, invited_by, invite_id,
                                 approved_at, nickname, student_id, course, class_arm)
    values (i.set_id, auth.uid(), v_status, i.created_by, i.id,
            case when v_status = 'active' then now() else null end,
            nullif(p_profile->>'nickname',''), nullif(p_profile->>'student_id',''),
            nullif(p_profile->>'course',''), nullif(p_profile->>'class_arm',''))
    on conflict (set_id, user_id) do update
      set status = excluded.status, invite_id = excluded.invite_id,
          invited_by = excluded.invited_by, approved_at = excluded.approved_at
    returning id into v_membership;
    -- Member role + public channels come from trg_member_baseline.
  end if;

  if i.grant_role_id is not null then
    insert into member_roles (membership_id, role_id, status, assigned_by)
    values (v_membership, i.grant_role_id, 'accepted', i.created_by) on conflict do nothing;
  end if;

  if i.scope = 'department' and i.department_id is not null then
    perform join_department(i.department_id, true);
  elsif i.scope = 'group' and i.group_id is not null then
    insert into group_members (group_id, membership_id, status, invited_by)
    values (i.group_id, v_membership, 'active', i.created_by) on conflict do nothing;
  elsif i.scope = 'channel' and i.channel_id is not null then
    insert into channel_members (channel_id, membership_id)
    values (i.channel_id, v_membership) on conflict do nothing;
  end if;

  update exco_appointments
     set membership_id = v_membership, status = 'accepted', responded_at = now()
   where invite_id = i.id and membership_id is null;

  update invites set use_count = use_count + 1 where id = i.id;
  insert into invite_redemptions (invite_id, user_id) values (i.id, auth.uid())
  on conflict do nothing;

  return jsonb_build_object(
    'set_id', i.set_id, 'membership_id', v_membership,
    'department_id', i.department_id, 'scope', i.scope);
end $$;

create or replace function join_set(
  p_set_id uuid, p_department_id uuid default null, p_profile jsonb default '{}'::jsonb)
returns uuid language plpgsql security definer set search_path = public, app, extensions as $$
declare s sets; v_existing set_memberships; v_membership uuid; v_status membership_status;
begin
  if auth.uid() is null then raise exception 'authentication required'; end if;
  -- Trusted path: lets app.guard_membership_self_edit allow the status change.
  perform set_config('app.membership_rpc', 'on', true);
  select * into s from sets where id = p_set_id;
  if not found then raise exception 'set not found'; end if;

  select * into v_existing from set_memberships where set_id = p_set_id and user_id = auth.uid();
  if found and v_existing.status = 'suspended' then
    raise exception 'Your membership in this set is suspended. Please contact the set administrators.';
  end if;
  if found and v_existing.status in ('active','pending') then
    return v_existing.id;
  end if;

  if s.join_policy = 'closed' then raise exception 'this set is not accepting new members'; end if;

  v_status := (case
                 when found and v_existing.status = 'removed' then 'pending'
                 when s.join_policy = 'open' then 'active'
                 else 'pending' end)::membership_status;

  insert into set_memberships (
    set_id, user_id, status, nickname, student_id, class_arm, course,
    admission_year, graduation_year, department_id, house_id, hostel_id,
    was_prefect, prefect_position, school_name_used
  ) values (
    p_set_id, auth.uid(), v_status,
    nullif(p_profile->>'nickname',''), nullif(p_profile->>'student_id',''),
    nullif(p_profile->>'class_arm',''), nullif(p_profile->>'course',''),
    nullif(p_profile->>'admission_year','')::int,
    coalesce(nullif(p_profile->>'graduation_year','')::int, s.graduation_year),
    p_department_id,
    nullif(p_profile->>'house_id','')::uuid, nullif(p_profile->>'hostel_id','')::uuid,
    coalesce((p_profile->>'was_prefect')::boolean, false),
    nullif(p_profile->>'prefect_position',''), nullif(p_profile->>'school_name_used','')
  )
  on conflict (set_id, user_id) do update set status = excluded.status
  returning id into v_membership;

  if v_status = 'active' then
    if p_department_id is not null then perform join_department(p_department_id, true); end if;
    insert into activity_feed (set_id, actor_id, verb, object_type, object_id, icon)
    values (p_set_id, auth.uid(), 'joined the set', 'membership', v_membership, 'user-plus');
  end if;

  return v_membership;
end $$;
