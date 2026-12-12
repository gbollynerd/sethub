-- Deleting a set.
-- * The owner can't delete a set directly: they send a request with a reason,
--   which SetHub admins see on /platform.
-- * SetHub admins can delete any set (with or without a request) or decline.
-- * SetHub admins can also pick a set's new owner from its members.
-- Requests keep a snapshot of the set's name so the record survives the delete.

create table if not exists set_deletion_requests (
  id               uuid primary key default gen_random_uuid(),
  set_id           uuid references sets(id) on delete set null,
  set_name         text not null,
  institution_name text,
  member_count     int,
  requested_by     uuid references auth.users(id) on delete set null,
  reason           text not null check (char_length(reason) between 10 and 2000),
  status           text not null default 'pending' check (status in ('pending', 'approved', 'declined', 'cancelled')),
  review_note      text,
  reviewed_by      uuid references auth.users(id) on delete set null,
  reviewed_at      timestamptz,
  created_at       timestamptz not null default now()
);
create unique index if not exists set_deletion_requests_one_pending
  on set_deletion_requests (set_id) where status = 'pending';
create index if not exists set_deletion_requests_status on set_deletion_requests (status, created_at);

alter table set_deletion_requests enable row level security;
drop policy if exists set_deletion_requests_read on set_deletion_requests;
create policy set_deletion_requests_read on set_deletion_requests for select to authenticated
  using (app.is_platform_admin() or (set_id is not null and app.is_set_owner(set_id)) or requested_by = auth.uid());
-- Writes only through the functions below.

/** Owner: ask SetHub to delete the set. */
create or replace function public.request_set_deletion(p_set uuid, p_reason text)
returns uuid language plpgsql security definer set search_path = public, app as $$
declare v_id uuid; v_name text; v_inst text; v_count int; r record;
begin
  if not app.is_set_owner(p_set) then raise exception 'Only the set owner can ask for it to be deleted.'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 10 then
    raise exception 'Tell SetHub why in a sentence or two (at least 10 characters).';
  end if;
  if exists (select 1 from set_deletion_requests where set_id = p_set and status = 'pending') then
    raise exception 'You''ve already asked for this set to be deleted. SetHub will get back to you.';
  end if;
  select s.name, i.name, s.member_count into v_name, v_inst, v_count
    from sets s left join institutions i on i.id = s.institution_id where s.id = p_set;
  insert into set_deletion_requests (set_id, set_name, institution_name, member_count, requested_by, reason)
  values (p_set, v_name, v_inst, v_count, auth.uid(), left(btrim(p_reason), 2000))
  returning id into v_id;
  perform log_audit(p_set, 'set.deletion_requested', 'set', p_set, null, left(btrim(p_reason), 500));

  for r in select user_id from platform_admins loop
    perform app.notify_user(
      r.user_id, null, null, 'platform.set_deletion',
      'Set deletion requested',
      coalesce(v_inst || ' · ', '') || v_name || ' — the owner wants it deleted.',
      '/platform?show=deletions', 'trash', 'normal', auth.uid(), 'set_deletion_request', v_id, null
    );
  end loop;
  return v_id;
end $$;

/** Owner: withdraw a pending request. */
create or replace function public.cancel_set_deletion_request(p_set uuid)
returns void language plpgsql security definer set search_path = public, app as $$
begin
  if not app.is_set_owner(p_set) then raise exception 'Only the set owner can withdraw the request.'; end if;
  update set_deletion_requests set status = 'cancelled', reviewed_at = now()
   where set_id = p_set and status = 'pending';
  if not found then raise exception 'There''s no deletion request waiting for this set.'; end if;
  perform log_audit(p_set, 'set.deletion_request_cancelled', 'set', p_set, null, null);
end $$;

/** SetHub admin: turn a request down. The owner is told why. */
create or replace function public.platform_decline_set_deletion(p_request uuid, p_note text)
returns void language plpgsql security definer set search_path = public, app as $$
declare v_req set_deletion_requests%rowtype;
begin
  if not app.is_platform_admin() then raise exception 'Only SetHub admins can review deletion requests.'; end if;
  if char_length(btrim(coalesce(p_note, ''))) < 5 then raise exception 'Tell the owner why (at least 5 characters).'; end if;
  update set_deletion_requests
     set status = 'declined', review_note = left(btrim(p_note), 1000), reviewed_by = auth.uid(), reviewed_at = now()
   where id = p_request and status = 'pending'
  returning * into v_req;
  if v_req.id is null then raise exception 'That request has already been handled.'; end if;
  if v_req.set_id is not null then
    perform log_audit(v_req.set_id, 'set.deletion_declined', 'set', v_req.set_id, null, left(btrim(p_note), 500));
    perform app.notify_user(
      v_req.requested_by, v_req.set_id, null, 'platform.set_deletion_declined',
      'Your set wasn''t deleted',
      'SetHub reviewed your request to delete ' || v_req.set_name || ': ' || left(btrim(p_note), 300),
      '/s/' || v_req.set_id::text || '/settings/delete', 'shield', 'normal', auth.uid(), 'set_deletion_request', v_req.id, null
    );
  end if;
end $$;

/**
 * SetHub admin: delete a set and everything in it. Approves any waiting
 * request, or records one so every deletion leaves a trace. Members' accounts
 * are untouched; school-wide projects stay, unlinked from the set.
 */
create or replace function public.platform_delete_set(p_set uuid, p_reason text)
returns void language plpgsql security definer set search_path = public, app as $$
declare v_name text; v_inst text; v_count int; v_owner uuid; v_req uuid;
begin
  if not app.is_platform_admin() then raise exception 'Only SetHub admins can delete a set.'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 5 then raise exception 'Record why the set is being deleted.'; end if;
  select s.name, i.name, s.member_count, s.owner_id into v_name, v_inst, v_count, v_owner
    from sets s left join institutions i on i.id = s.institution_id where s.id = p_set;
  if v_name is null then raise exception 'That set no longer exists.'; end if;

  update set_deletion_requests
     set status = 'approved', review_note = left(btrim(p_reason), 1000), reviewed_by = auth.uid(), reviewed_at = now()
   where set_id = p_set and status = 'pending'
  returning id into v_req;
  if v_req is null then
    insert into set_deletion_requests (set_id, set_name, institution_name, member_count, requested_by, reason,
                                       status, review_note, reviewed_by, reviewed_at)
    values (p_set, v_name, v_inst, v_count, auth.uid(), 'Deleted by SetHub: ' || left(btrim(p_reason), 1900),
            'approved', left(btrim(p_reason), 1000), auth.uid(), now())
    returning id into v_req;
  end if;

  -- Membership triggers only allow changes made through trusted paths.
  perform set_config('app.membership_rpc', 'on', true);
  delete from sets where id = p_set;

  if v_owner is not null and v_owner <> auth.uid() then
    perform app.notify_user(
      v_owner, null, null, 'platform.set_deleted',
      'Your set was deleted',
      coalesce(v_inst || ' · ', '') || v_name || ' has been deleted by SetHub.',
      '/app', 'trash', 'normal', auth.uid(), 'set_deletion_request', v_req, null
    );
  end if;
end $$;

/** SetHub admin: the active members of a set, to pick a new owner from. */
create or replace function public.platform_set_members(p_set uuid)
returns table (membership_id uuid, user_id uuid, display_name text, email text, is_owner boolean)
language plpgsql stable security definer set search_path = public, app as $$
begin
  if not app.is_platform_admin() then raise exception 'Only SetHub admins can see this.'; end if;
  return query
    select m.id, m.user_id, coalesce(p.display_name, 'Member')::text, p.email::text, (s.owner_id = m.user_id)
      from set_memberships m
      join sets s on s.id = m.set_id
      left join profiles p on p.id = m.user_id
     where m.set_id = p_set and m.status = 'active'
     order by (s.owner_id = m.user_id) desc, p.display_name nulls last;
end $$;

do $$
declare f text;
begin
  foreach f in array array[
    'public.request_set_deletion(uuid, text)',
    'public.cancel_set_deletion_request(uuid)',
    'public.platform_decline_set_deletion(uuid, text)',
    'public.platform_delete_set(uuid, text)',
    'public.platform_set_members(uuid)'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
