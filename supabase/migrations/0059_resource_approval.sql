-- 0059: resources a member adds wait for approval.
--
-- Documents, album photos and useful links added by someone without the
-- matching "manage" permission start as 'pending'. Until approved they are
-- visible only to the person who added them and to the people who can approve
-- (owner, or documents.manage / albums.manage / links.manage). Approvers get a
-- notification; the member is told when it's approved or not.
-- Members can edit or delete only what they added; managers can delete any.
-- Storage gains a delete rule so removing an item removes its file too.

alter table documents    add column if not exists status text not null default 'approved',
                         add column if not exists reviewed_by uuid references profiles(id) on delete set null,
                         add column if not exists reviewed_at timestamptz,
                         add column if not exists review_note text;
alter table album_media  add column if not exists status text not null default 'approved',
                         add column if not exists reviewed_by uuid references profiles(id) on delete set null,
                         add column if not exists reviewed_at timestamptz,
                         add column if not exists review_note text;
alter table useful_links add column if not exists status text not null default 'approved',
                         add column if not exists reviewed_by uuid references profiles(id) on delete set null,
                         add column if not exists reviewed_at timestamptz,
                         add column if not exists review_note text;
do $$ begin
  alter table documents    add constraint documents_status_chk    check (status in ('pending','approved','rejected'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table album_media  add constraint album_media_status_chk  check (status in ('pending','approved','rejected'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table useful_links add constraint useful_links_status_chk check (status in ('pending','approved','rejected'));
exception when duplicate_object then null; end $$;
create index if not exists documents_pending_idx    on documents (set_id)  where status = 'pending';
create index if not exists album_media_pending_idx  on album_media (album_id) where status = 'pending';
create index if not exists useful_links_pending_idx on useful_links (set_id) where status = 'pending';

-- Who may approve a resource of this kind.
create or replace function app.can_approve_resource(p_kind text, p_set uuid, p_dept uuid, p_user uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public, app as $$
  select app.is_set_owner(p_set, p_user)
      or app.has_perm(p_set,
           case p_kind when 'document' then 'documents.manage' when 'photo' then 'albums.manage' else 'links.manage' end,
           p_dept, p_user);
$$;

-- Sets the status on insert, and stops anyone but an approver changing it.
create or replace function app.trg_resource_status()
returns trigger language plpgsql security definer set search_path = public, app as $$
declare v_kind text; v_set uuid; v_dept uuid; v_ok boolean;
begin
  if tg_table_name = 'documents' then
    v_kind := 'document'; v_set := new.set_id; v_dept := new.department_id;
  elsif tg_table_name = 'useful_links' then
    v_kind := 'link'; v_set := new.set_id; v_dept := new.department_id;
  else
    v_kind := 'photo';
    select a.set_id, a.department_id into v_set, v_dept from albums a where a.id = new.album_id;
  end if;
  v_ok := auth.uid() is null  -- service role / migrations
       or app.can_approve_resource(v_kind, v_set, v_dept)
       or (v_kind = 'photo' and exists (select 1 from albums a where a.id = new.album_id and a.created_by = auth.uid()));

  if tg_op = 'INSERT' then
    new.status := case when v_ok then 'approved' else 'pending' end;
    new.reviewed_by := null; new.reviewed_at := null; new.review_note := null;
  elsif not v_ok then
    new.status := old.status; new.reviewed_by := old.reviewed_by;
    new.reviewed_at := old.reviewed_at; new.review_note := old.review_note;
  elsif new.status is distinct from old.status then
    new.reviewed_by := auth.uid(); new.reviewed_at := now();
  end if;
  return new;
end $$;

drop trigger if exists trg_resource_status on documents;
create trigger trg_resource_status before insert or update on documents for each row execute function app.trg_resource_status();
drop trigger if exists trg_resource_status on album_media;
create trigger trg_resource_status before insert or update on album_media for each row execute function app.trg_resource_status();
drop trigger if exists trg_resource_status on useful_links;
create trigger trg_resource_status before insert or update on useful_links for each row execute function app.trg_resource_status();

-- Notifications: approvers when something is waiting; the member once it's decided.
create or replace function app.trg_resource_notify()
returns trigger language plpgsql security definer set search_path = public, app, extensions as $$
declare v_kind text; v_set uuid; v_dept uuid; v_by uuid; v_label text; v_name text; v_href text; r record;
begin
  if tg_table_name = 'documents' then
    v_kind := 'document'; v_set := new.set_id; v_dept := new.department_id; v_by := new.uploaded_by;
    v_label := 'a document, "' || left(new.title, 80) || '"';
    v_href := '/s/' || v_set::text || '/resources/review';
  elsif tg_table_name = 'useful_links' then
    v_kind := 'link'; v_set := new.set_id; v_dept := new.department_id; v_by := new.created_by;
    v_label := 'a link, "' || left(new.title, 80) || '"';
    v_href := '/s/' || v_set::text || '/resources/review';
  else
    v_kind := 'photo'; v_by := new.uploaded_by;
    select a.set_id, a.department_id, 'a photo to "' || left(a.title, 80) || '"' into v_set, v_dept, v_label from albums a where a.id = new.album_id;
    v_href := '/s/' || v_set::text || '/resources/review';
  end if;

  if tg_op = 'INSERT' and new.status = 'pending' then
    select coalesce(display_name, 'A member') into v_name from profiles where id = v_by;
    -- One notification per approver per batch: skip if they already have an unread one for this kind.
    for r in
      select m.user_id from set_memberships m
       where m.set_id = v_set and m.status = 'active' and m.user_id is distinct from v_by
         and app.can_approve_resource(v_kind, v_set, v_dept, m.user_id)
         and not exists (select 1 from notifications n where n.user_id = m.user_id and n.set_id = v_set
                           and n.kind = 'resource.pending' and n.read_at is null
                           and n.created_at > now() - interval '1 hour')
    loop
      perform app.notify_user(r.user_id, v_set, v_dept, 'resource.pending', 'Waiting for your approval',
        v_name || ' added ' || v_label || '. It shows to everyone once approved.',
        v_href, 'upload', 'normal', v_by, tg_table_name, new.id, null);
    end loop;
  elsif tg_op = 'UPDATE' and old.status = 'pending' and new.status in ('approved', 'rejected') then
    perform app.notify_user(v_by, v_set, v_dept, 'resource.reviewed',
      case when new.status = 'approved' then 'Approved and shared' else 'Not approved' end,
      case when new.status = 'approved' then 'Everyone in the set can now see ' || v_label || '.'
           else 'Your ' || replace(v_label, 'a ', '') || ' wasn''t approved' || coalesce(': ' || new.review_note, '.') end,
      case v_kind when 'document' then '/s/' || v_set::text || '/resources/documents'
                  when 'link' then '/s/' || v_set::text || '/resources/links'
                  else '/s/' || v_set::text || '/resources/albums/' || new.album_id::text end,
      case when new.status = 'approved' then 'check' else 'info' end, 'normal', auth.uid(), tg_table_name, new.id, null);
  end if;
  return null;
exception when others then
  raise warning 'trg_resource_notify failed: %', sqlerrm;
  return null;
end $$;

drop trigger if exists trg_resource_notify on documents;
create trigger trg_resource_notify after insert or update of status on documents for each row execute function app.trg_resource_notify();
drop trigger if exists trg_resource_notify on album_media;
create trigger trg_resource_notify after insert or update of status on album_media for each row execute function app.trg_resource_notify();
drop trigger if exists trg_resource_notify on useful_links;
create trigger trg_resource_notify after insert or update of status on useful_links for each row execute function app.trg_resource_notify();

-- Album photo counts include approved photos only.
create or replace function app.sync_album_count()
returns trigger language plpgsql security definer set search_path = public, app as $$
declare target uuid := coalesce(new.album_id, old.album_id);
begin
  update albums a set media_count = (select count(*) from album_media m where m.album_id = target and m.status = 'approved')
   where a.id = target;
  return null;
end $$;
drop trigger if exists trg_album_count on album_media;
create trigger trg_album_count after insert or delete or update of status on album_media
  for each row execute function app.sync_album_count();

-- ---------------------------------------------------------------- RLS ---
-- Documents
drop policy if exists documents_select on documents;
create policy documents_select on documents for select to authenticated
  using (app.is_set_member(set_id)
     and (department_id is null or app.is_department_member(department_id))
     and (group_id is null or app.is_group_member(group_id))
     and (visibility <> 'admins' or app.is_set_admin(set_id))
     and (status = 'approved' or uploaded_by = auth.uid() or app.can_approve_resource('document', set_id, department_id)));
drop policy if exists documents_write on documents;
drop policy if exists documents_insert on documents;
create policy documents_insert on documents for insert to authenticated
  with check (app.is_set_member(set_id)
          and (department_id is null or app.is_department_member(department_id) or app.has_perm(set_id, 'documents.manage', department_id))
          and (uploaded_by = auth.uid() or app.has_perm(set_id, 'documents.manage', department_id)));
drop policy if exists documents_update on documents;
create policy documents_update on documents for update to authenticated
  using (app.can_approve_resource('document', set_id, department_id) or uploaded_by = auth.uid())
  with check (app.can_approve_resource('document', set_id, department_id) or uploaded_by = auth.uid());
drop policy if exists documents_delete on documents;
create policy documents_delete on documents for delete to authenticated
  using (app.can_approve_resource('document', set_id, department_id) or uploaded_by = auth.uid());

-- Album photos
drop policy if exists album_media_select on album_media;
create policy album_media_select on album_media for select to authenticated
  using (exists (select 1 from albums a where a.id = album_media.album_id and app.is_set_member(a.set_id)
                   and (a.department_id is null or app.is_department_member(a.department_id))
                   and (album_media.status = 'approved' or album_media.uploaded_by = auth.uid()
                        or a.created_by = auth.uid() or app.can_approve_resource('photo', a.set_id, a.department_id))));
drop policy if exists album_media_write on album_media;
drop policy if exists album_media_insert on album_media;
create policy album_media_insert on album_media for insert to authenticated
  with check (uploaded_by = auth.uid() and exists (select 1 from albums a where a.id = album_media.album_id
                and ((a.allow_uploads and app.is_set_member(a.set_id)
                      and (a.department_id is null or app.is_department_member(a.department_id)))
                     or a.created_by = auth.uid()
                     or app.has_perm(a.set_id, 'albums.manage', a.department_id))));
drop policy if exists album_media_update on album_media;
create policy album_media_update on album_media for update to authenticated
  using (uploaded_by = auth.uid() or exists (select 1 from albums a where a.id = album_media.album_id
           and (a.created_by = auth.uid() or app.can_approve_resource('photo', a.set_id, a.department_id))));
drop policy if exists album_media_delete on album_media;
create policy album_media_delete on album_media for delete to authenticated
  using (uploaded_by = auth.uid() or exists (select 1 from albums a where a.id = album_media.album_id
           and (a.created_by = auth.uid() or app.can_approve_resource('photo', a.set_id, a.department_id))));

-- Useful links: members may suggest one
drop policy if exists links_select on useful_links;
create policy links_select on useful_links for select to authenticated
  using (app.is_set_member(set_id) and (department_id is null or app.is_department_member(department_id))
     and (status = 'approved' or created_by = auth.uid() or app.can_approve_resource('link', set_id, department_id)));
drop policy if exists links_write on useful_links;
drop policy if exists links_insert on useful_links;
create policy links_insert on useful_links for insert to authenticated
  with check (app.is_set_member(set_id)
          and (department_id is null or app.is_department_member(department_id) or app.has_perm(set_id, 'links.manage', department_id))
          and (created_by = auth.uid() or app.has_perm(set_id, 'links.manage', department_id)));
drop policy if exists links_update on useful_links;
create policy links_update on useful_links for update to authenticated
  using (app.can_approve_resource('link', set_id, department_id) or created_by = auth.uid())
  with check (app.can_approve_resource('link', set_id, department_id) or created_by = auth.uid());
drop policy if exists links_delete on useful_links;
create policy links_delete on useful_links for delete to authenticated
  using (app.can_approve_resource('link', set_id, department_id) or created_by = auth.uid());

-- Storage: the uploader, or someone who manages that kind of file, can remove it.
drop policy if exists "uploader or manager delete" on storage.objects;
create policy "uploader or manager delete" on storage.objects for delete to authenticated
  using (bucket_id in ('albums', 'documents')
     and app.path_set_id(name) is not null
     and (owner_id = auth.uid()::text
          or app.is_set_owner(app.path_set_id(name))
          or app.has_perm(app.path_set_id(name), case bucket_id when 'albums' then 'albums.manage' else 'documents.manage' end, null)));
