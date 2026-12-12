-- 0059's triggers read new.album_id on every table, but only album_media has
-- that column. PL/pgSQL resolves the field even in a branch that would not
-- run, so every document and link insert failed, and approve/reject
-- notifications for documents and links were silently dropped.
-- Read the album id through jsonb so the code works on all three tables.

create or replace function app.trg_resource_status()
returns trigger language plpgsql security definer set search_path = public, app as $$
declare v_kind text; v_set uuid; v_dept uuid; v_ok boolean; v_album uuid;
begin
  if tg_table_name = 'documents' then
    v_kind := 'document'; v_set := new.set_id; v_dept := new.department_id;
  elsif tg_table_name = 'useful_links' then
    v_kind := 'link'; v_set := new.set_id; v_dept := new.department_id;
  else
    v_kind := 'photo';
    v_album := (to_jsonb(new) ->> 'album_id')::uuid;
    select a.set_id, a.department_id into v_set, v_dept from albums a where a.id = v_album;
  end if;
  v_ok := auth.uid() is null
       or app.can_approve_resource(v_kind, v_set, v_dept)
       or (v_kind = 'photo' and exists (select 1 from albums a where a.id = v_album and a.created_by = auth.uid()));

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

create or replace function app.trg_resource_notify()
returns trigger language plpgsql security definer set search_path = public, app, extensions as $$
declare v_kind text; v_set uuid; v_dept uuid; v_by uuid; v_label text; v_name text; v_href text; v_album uuid; r record;
begin
  if tg_table_name = 'documents' then
    v_kind := 'document'; v_set := new.set_id; v_dept := new.department_id; v_by := new.uploaded_by;
    v_label := 'a document, "' || left(new.title, 80) || '"';
  elsif tg_table_name = 'useful_links' then
    v_kind := 'link'; v_set := new.set_id; v_dept := new.department_id; v_by := new.created_by;
    v_label := 'a link, "' || left(new.title, 80) || '"';
  else
    v_kind := 'photo';
    v_by := (to_jsonb(new) ->> 'uploaded_by')::uuid;
    v_album := (to_jsonb(new) ->> 'album_id')::uuid;
    select a.set_id, a.department_id, 'a photo to "' || left(a.title, 80) || '"' into v_set, v_dept, v_label from albums a where a.id = v_album;
  end if;
  v_href := '/s/' || v_set::text || '/resources/review';

  if tg_op = 'INSERT' and new.status = 'pending' then
    select coalesce(display_name, 'A member') into v_name from profiles where id = v_by;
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
                  else '/s/' || v_set::text || '/resources/albums/' || v_album::text end,
      case when new.status = 'approved' then 'check' else 'info' end, 'normal', auth.uid(), tg_table_name, new.id, null);
  end if;
  return null;
exception when others then
  raise warning 'trg_resource_notify failed: %', sqlerrm;
  return null;
end $$;
