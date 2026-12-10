-- ============================================================================
-- 0036 — Set verification: who is allowed to run a school's set?
--
-- Problem: create_set lets any signed-in person create "Babcock University —
-- Class of 2012" and become its owner. Because a school/year/programme can
-- only have one set (unique index), the first person to arrive squats on it.
--
-- Model:
--   * Every new set is UNVERIFIED (sets.status = 'pending'). It works for
--     chat, profiles, events and so on, but cannot collect money (no dues, no
--     fundraising) until verified — money is where impersonation does damage.
--     Every member sees an "Unverified" badge.
--   * The owner submits a verification request: their role in the class and
--     how SetHub can confirm it (alumni association, school office, etc.).
--   * Classmates vouch: "I was in this class and I recognise the organiser."
--     Vouches are evidence, not an automatic pass.
--   * A SetHub platform admin reviews and approves or rejects.
--   * Anyone signed in can report a set (impersonation, wrong school,
--     duplicate) or claim it ("I'm the real class president"). Platform admins
--     resolve reports and can move ownership.
--
-- Bootstrap: platform_admins is empty today. After applying, add yourself:
--   insert into platform_admins (user_id, role)
--   select id, 'admin' from auth.users where email = 'YOU@EXAMPLE.COM';
-- ============================================================================

alter table sets add column if not exists verification_note text;

create table if not exists set_verification_requests (
  id            uuid primary key default gen_random_uuid(),
  set_id        uuid not null references sets(id) on delete cascade,
  submitted_by  uuid not null references profiles(id) on delete cascade,
  role_in_set   text not null check (char_length(btrim(role_in_set)) between 2 and 120),
  evidence      text not null check (char_length(btrim(evidence)) between 20 and 2000),
  contact_phone text check (contact_phone is null or contact_phone ~ '^\+?[0-9]{7,15}$'),
  status        text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'withdrawn')),
  reviewer_id   uuid references profiles(id),
  reviewed_at   timestamptz,
  review_note   text check (review_note is null or char_length(review_note) <= 1000),
  created_at    timestamptz not null default now()
);
create unique index if not exists set_verification_one_pending
  on set_verification_requests (set_id) where status = 'pending';
alter table set_verification_requests enable row level security;

create table if not exists set_vouches (
  set_id        uuid not null references sets(id) on delete cascade,
  membership_id uuid not null references set_memberships(id) on delete cascade,
  note          text check (note is null or char_length(note) <= 280),
  created_at    timestamptz not null default now(),
  primary key (set_id, membership_id)
);
alter table set_vouches enable row level security;

create table if not exists set_reports (
  id              uuid primary key default gen_random_uuid(),
  set_id          uuid not null references sets(id) on delete cascade,
  reporter_id     uuid not null references profiles(id) on delete cascade,
  kind            text not null check (kind in ('impersonation', 'claim_ownership', 'duplicate', 'wrong_school', 'other')),
  details         text not null check (char_length(btrim(details)) between 20 and 2000),
  contact         text check (contact is null or char_length(contact) <= 200),
  status          text not null default 'open' check (status in ('open', 'resolved', 'dismissed')),
  resolved_by     uuid references profiles(id),
  resolved_at     timestamptz,
  resolution_note text check (resolution_note is null or char_length(resolution_note) <= 1000),
  created_at      timestamptz not null default now()
);
create index if not exists set_reports_open on set_reports (status, created_at desc);
alter table set_reports enable row level security;

-- Reads only; every write goes through the RPCs below.
drop policy if exists set_verif_select on set_verification_requests;
create policy set_verif_select on set_verification_requests for select to authenticated
  using (app.is_set_owner(set_id) or app.has_perm(set_id, 'settings.manage') or app.is_platform_admin());

drop policy if exists set_vouches_select on set_vouches;
create policy set_vouches_select on set_vouches for select to authenticated
  using (app.is_set_member(set_id) or app.is_platform_admin());

drop policy if exists set_reports_select on set_reports;
create policy set_reports_select on set_reports for select to authenticated
  using (reporter_id = auth.uid() or app.is_platform_admin());

-- -------------------------------------------------------------- helpers --
create or replace function app.set_is_verified(p_set uuid)
returns boolean language sql stable security definer set search_path = public, app as $$
  select exists (select 1 from sets where id = p_set and status = 'verified');
$$;

-- No money collection until verified.
create or replace function app.require_verified_set()
returns trigger language plpgsql security definer set search_path = public, app as $$
begin
  if new.set_id is null or app.is_platform_admin() or app.set_is_verified(new.set_id) then
    return new;
  end if;
  raise exception 'This set has not been verified yet, so it cannot collect money. The owner can request verification under Settings → Verification.'
    using errcode = 'P0001';
end $$;

drop trigger if exists trg_require_verified_dues on dues;
create trigger trg_require_verified_dues before insert on dues
  for each row execute function app.require_verified_set();
drop trigger if exists trg_require_verified_campaigns on donation_campaigns;
create trigger trg_require_verified_campaigns before insert on donation_campaigns
  for each row execute function app.require_verified_set();

-- ----------------------------------------------------------------- RPCs --
create or replace function public.am_platform_admin()
returns boolean language sql stable security definer set search_path = public, app as $$
  select app.is_platform_admin();
$$;

/** Everything the verification screen and banners need, in one call. */
create or replace function public.set_verification_state(p_set uuid)
returns jsonb language plpgsql stable security definer set search_path = public, app as $$
declare s sets; v_member uuid; r set_verification_requests; v_admin boolean;
begin
  select * into s from sets where id = p_set;
  if not found then raise exception 'Set not found.'; end if;
  v_member := app.membership_id(p_set);
  v_admin := app.is_set_owner(p_set) or app.has_perm(p_set, 'settings.manage');
  if v_member is null and not app.is_platform_admin() then
    return jsonb_build_object('status', case when s.status = 'verified' then 'verified' else 'unverified' end);
  end if;

  select * into r from set_verification_requests
   where set_id = p_set order by created_at desc limit 1;

  return jsonb_build_object(
    'status', case when s.status = 'verified' then 'verified'
                   when s.status = 'rejected' then 'rejected'
                   when r.status = 'pending' then 'in_review'
                   else 'unverified' end,
    'verified_at', s.verified_at,
    'note', case when v_admin then s.verification_note end,
    'vouches', (select count(*) from set_vouches where set_id = p_set),
    'vouches_suggested', 5,
    'i_vouched', exists (select 1 from set_vouches where set_id = p_set and membership_id = v_member),
    'i_am_owner', s.owner_id = auth.uid(),
    'owner_name', (select display_name from profiles where id = s.owner_id),
    'request', case when v_admin and r.id is not null then jsonb_build_object(
        'id', r.id, 'status', r.status, 'role_in_set', r.role_in_set, 'evidence', r.evidence,
        'contact_phone', r.contact_phone, 'created_at', r.created_at, 'review_note', r.review_note) end,
    'open_reports', case when v_admin then (select count(*) from set_reports where set_id = p_set and status = 'open') end
  );
end $$;

create or replace function public.request_set_verification(p_set uuid, p_role text, p_evidence text, p_phone text default null)
returns uuid language plpgsql security definer set search_path = public, app as $$
declare v_id uuid; v_phone text := nullif(regexp_replace(coalesce(p_phone, ''), '[^0-9+]', '', 'g'), '');
begin
  if not app.is_set_owner(p_set) then raise exception 'Only the set owner can request verification.'; end if;
  if app.set_is_verified(p_set) then raise exception 'This set is already verified.'; end if;
  if char_length(btrim(coalesce(p_role, ''))) < 2 then raise exception 'Tell us your role in the class.'; end if;
  if char_length(btrim(coalesce(p_evidence, ''))) < 20 then
    raise exception 'Tell us how we can confirm you represent this class (at least 20 characters).';
  end if;

  update set_verification_requests
     set role_in_set = btrim(p_role), evidence = btrim(p_evidence), contact_phone = v_phone, created_at = now()
   where set_id = p_set and status = 'pending'
  returning id into v_id;

  if v_id is null then
    insert into set_verification_requests (set_id, submitted_by, role_in_set, evidence, contact_phone)
    values (p_set, auth.uid(), btrim(p_role), btrim(p_evidence), v_phone)
    returning id into v_id;
  end if;

  update sets set status = 'pending', verification_note = null where id = p_set and status <> 'verified';
  perform log_audit(p_set, 'set.verification_requested', 'set', p_set, null, left(btrim(p_role), 120));
  return v_id;
end $$;

create or replace function public.vouch_for_set(p_set uuid, p_note text default null)
returns integer language plpgsql security definer set search_path = public, app as $$
declare v_member uuid;
begin
  v_member := app.membership_id(p_set);
  if v_member is null then raise exception 'Only members of this set can vouch for it.'; end if;
  if app.is_set_owner(p_set) then raise exception 'The owner can''t vouch for their own set.'; end if;
  insert into set_vouches (set_id, membership_id, note)
  values (p_set, v_member, nullif(left(btrim(coalesce(p_note, '')), 280), ''))
  on conflict (set_id, membership_id) do update set note = excluded.note;
  return (select count(*)::int from set_vouches where set_id = p_set);
end $$;

create or replace function public.withdraw_vouch(p_set uuid)
returns integer language plpgsql security definer set search_path = public, app as $$
begin
  delete from set_vouches where set_id = p_set and membership_id = app.membership_id(p_set);
  return (select count(*)::int from set_vouches where set_id = p_set);
end $$;

/** Anyone signed in can report a set or claim it — members and outsiders alike. */
create or replace function public.report_set(p_set uuid, p_kind text, p_details text, p_contact text default null)
returns uuid language plpgsql security definer set search_path = public, app as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  if not exists (select 1 from sets where id = p_set) then raise exception 'Set not found.'; end if;
  if p_kind not in ('impersonation', 'claim_ownership', 'duplicate', 'wrong_school', 'other') then
    raise exception 'Pick what the problem is.';
  end if;
  if char_length(btrim(coalesce(p_details, ''))) < 20 then
    raise exception 'Please give a little more detail (at least 20 characters).';
  end if;
  if (select count(*) from set_reports where reporter_id = auth.uid() and status = 'open') >= 5 then
    raise exception 'You already have several open reports. We''ll get back to you on those first.';
  end if;
  insert into set_reports (set_id, reporter_id, kind, details, contact)
  values (p_set, auth.uid(), p_kind, left(btrim(p_details), 2000), nullif(left(btrim(coalesce(p_contact, '')), 200), ''))
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.review_set_verification(p_request uuid, p_approve boolean, p_note text default null)
returns void language plpgsql security definer set search_path = public, app as $$
declare r set_verification_requests; v_owner uuid;
begin
  if not app.is_platform_admin() then raise exception 'Only SetHub admins can review verification.'; end if;
  select * into r from set_verification_requests where id = p_request for update;
  if not found or r.status <> 'pending' then raise exception 'That request is no longer pending.'; end if;

  update set_verification_requests
     set status = case when p_approve then 'approved' else 'rejected' end,
         reviewer_id = auth.uid(), reviewed_at = now(), review_note = nullif(left(btrim(coalesce(p_note, '')), 1000), '')
   where id = p_request;

  update sets
     set status = case when p_approve then 'verified' else 'rejected' end::verification_status,
         verified_at = case when p_approve then now() else null end,
         verified_by = case when p_approve then auth.uid() else null end,
         verification_note = nullif(left(btrim(coalesce(p_note, '')), 1000), '')
   where id = r.set_id
  returning owner_id into v_owner;

  perform app.notify_user(
    v_owner, r.set_id, null, case when p_approve then 'set.verified' else 'set.verification_rejected' end,
    case when p_approve then 'Your set is verified' else 'Verification needs more information' end,
    case when p_approve then 'Dues and fundraising are now unlocked.'
         else coalesce(nullif(btrim(p_note), ''), 'See Settings → Verification for details.') end,
    '/s/' || r.set_id::text || '/settings/verification', 'shield', 'high', auth.uid(),
    'set_verification_requests', r.id, 'admin_actions');
end $$;

create or replace function public.resolve_set_report(p_report uuid, p_status text, p_note text default null)
returns void language plpgsql security definer set search_path = public, app as $$
begin
  if not app.is_platform_admin() then raise exception 'Only SetHub admins can resolve reports.'; end if;
  if p_status not in ('resolved', 'dismissed') then raise exception 'Pick resolved or dismissed.'; end if;
  update set_reports
     set status = p_status, resolved_by = auth.uid(), resolved_at = now(),
         resolution_note = nullif(left(btrim(coalesce(p_note, '')), 1000), '')
   where id = p_report and status = 'open';
  if not found then raise exception 'That report is already closed.'; end if;
end $$;

/** Platform admin: hand a set to its rightful organiser after a claim checks out. */
create or replace function public.platform_transfer_set(p_set uuid, p_to_membership uuid, p_reason text)
returns void language plpgsql security definer set search_path = public, app as $$
declare v_to uuid; v_from uuid; v_owner_role uuid;
begin
  if not app.is_platform_admin() then raise exception 'Only SetHub admins can transfer a set.'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 5 then raise exception 'Record why the set is moving.'; end if;
  select user_id into v_to from set_memberships where id = p_to_membership and set_id = p_set and status = 'active';
  if v_to is null then raise exception 'The new owner must be an active member of the set.'; end if;
  select owner_id into v_from from sets where id = p_set;

  update sets set owner_id = v_to where id = p_set;
  insert into set_ownership_transfers (set_id, from_user, to_user, reason, accepted_at, created_by)
  values (p_set, v_from, v_to, btrim(p_reason), now(), auth.uid());

  select id into v_owner_role from set_roles where set_id = p_set and is_owner_role;
  if v_owner_role is not null then
    delete from member_roles mr using set_memberships m
     where mr.membership_id = m.id and m.set_id = p_set and m.user_id = v_from and mr.role_id = v_owner_role;
    insert into member_roles (membership_id, role_id, status, source)
    values (p_to_membership, v_owner_role, 'accepted', 'system')
    on conflict (membership_id, role_id) do update set status = 'accepted';
  end if;
  perform log_audit(p_set, 'set.ownership_transferred', 'set', p_set, null, btrim(p_reason));
end $$;

do $$
declare f text;
begin
  foreach f in array array[
    'public.am_platform_admin()',
    'public.set_verification_state(uuid)',
    'public.request_set_verification(uuid, text, text, text)',
    'public.vouch_for_set(uuid, text)',
    'public.withdraw_vouch(uuid)',
    'public.report_set(uuid, text, text, text)',
    'public.review_set_verification(uuid, boolean, text)',
    'public.resolve_set_report(uuid, text, text)',
    'public.platform_transfer_set(uuid, uuid, text)'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
