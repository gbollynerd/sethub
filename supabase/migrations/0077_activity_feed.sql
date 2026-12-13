-- 0077: Recent activity that tells the whole story — and only to the right people.
--
-- Before: only joining through the Join button and birthdays were logged, so
-- people who came in through an invite link or were approved never appeared.
-- Now one logger records:
--   joined the set · took office as <position> · posted an announcement ·
--   created an event · started a poll · opened a quiz · opened nominations /
--   opened voting / published the results · created an album · shared a
--   document / a link
--
-- Privacy: an item that belongs to a department, a private group/committee or
-- a private channel carries that scope, and is shown only to people inside it.
-- This is checked when the feed is read, so making a group private later hides
-- its past items from outsiders straight away. Items only admins may see
-- (private events, admin-only files) are never logged.

alter table activity_feed add column if not exists group_id uuid references groups(id) on delete cascade;
alter table activity_feed add column if not exists channel_id uuid references channels(id) on delete cascade;

-- Can the signed-in member see an item with this scope?
create or replace function app.can_see_activity(p_dept uuid, p_group uuid, p_channel uuid)
returns boolean
language sql stable security definer
set search_path = public, app
as $$
  select (p_dept is null or app.is_department_member(p_dept, auth.uid()))
     and (p_group is null
          or app.is_group_member(p_group, auth.uid())
          or exists (select 1 from groups g where g.id = p_group and g.visibility = 'public' and g.archived_at is null))
     and (p_channel is null
          or exists (select 1 from channels c where c.id = p_channel and c.visibility = 'public' and c.archived_at is null)
          or exists (select 1 from channel_members cm join set_memberships m on m.id = cm.membership_id
                      where cm.channel_id = p_channel and m.user_id = auth.uid() and m.status = 'active'));
$$;
grant execute on function app.can_see_activity(uuid, uuid, uuid) to authenticated;

drop policy if exists activity_select on activity_feed;
create policy activity_select on activity_feed for select using (
  app.is_set_member(set_id) and app.can_see_activity(department_id, group_id, channel_id));

-- The dashboard reads activity through set_dashboard (which bypasses row
-- security), so apply the same check there.
do $$
declare d text; n text;
begin
  d := pg_get_functiondef('public.set_dashboard'::regproc);
  n := replace(d, 'where af.set_id = p_set_id order by af.created_at desc limit 8',
               'where af.set_id = p_set_id and app.can_see_activity(af.department_id, af.group_id, af.channel_id) order by af.created_at desc limit 8');
  if n = d then raise exception 'set_dashboard activity query not found; not patched'; end if;
  execute n;
end $$;

-- Skip exact repeats (same set, verb and object), e.g. join_set and the
-- membership trigger both logging one join. Birthdays repeat yearly.
create or replace function app.activity_dedupe()
returns trigger language plpgsql as $$
begin
  if new.object_id is not null and exists (
       select 1 from activity_feed a
        where a.set_id = new.set_id and a.verb = new.verb and a.object_id = new.object_id
          and (new.verb not like '%birthday%' or a.created_at > now() - interval '1 day')) then
    return null;
  end if;
  return new;
end $$;

drop trigger if exists activity_dedupe on activity_feed;
create trigger activity_dedupe before insert on activity_feed
  for each row execute function app.activity_dedupe();

create or replace function app.log_activity(
  p_set uuid, p_actor uuid, p_verb text, p_type text, p_object uuid, p_label text, p_href text, p_icon text,
  p_dept uuid default null, p_group uuid default null, p_channel uuid default null
) returns void
language sql security definer
set search_path = public, app
as $$
  insert into activity_feed (set_id, actor_id, verb, object_type, object_id, object_label, href, icon, department_id, group_id, channel_id)
  values (p_set, p_actor, p_verb, p_type, p_object, left(p_label, 160), p_href, p_icon, p_dept, p_group, p_channel);
$$;
revoke execute on function app.log_activity(uuid, uuid, text, text, uuid, text, text, text, uuid, uuid, uuid) from public, anon, authenticated;

create or replace function app.trg_activity()
returns trigger
language plpgsql security definer
set search_path = public, app
as $$
declare
  v_base text;
  v_set uuid; v_user uuid; v_pos text; v_dept uuid;
begin
  if tg_table_name = 'set_memberships' then
    if new.status = 'active' and (tg_op = 'INSERT' or old.status is distinct from 'active') then
      perform app.log_activity(new.set_id, new.user_id, 'joined the set', 'membership', new.id, null,
        '/s/' || new.set_id || '/people/' || new.id, 'user-plus');
    end if;
    return new;
  end if;

  if tg_table_name = 'exco_appointments' then
    if new.status = 'accepted' and (tg_op = 'INSERT' or old.status is distinct from 'accepted') then
      select p.set_id, m.user_id, p.name, p.department_id into v_set, v_user, v_pos, v_dept
        from exco_positions p join set_memberships m on m.id = new.membership_id
       where p.id = new.position_id;
      if v_set is not null then
        perform app.log_activity(v_set, v_user, 'took office as', 'exco_appointment', new.id, v_pos,
          '/s/' || v_set || '/excos', 'exco', v_dept);
      end if;
    end if;
    return new;
  end if;

  v_base := '/s/' || new.set_id;

  if tg_table_name = 'announcements' then
    if new.status in ('open', 'published') and (tg_op = 'INSERT' or old.status is distinct from new.status) then
      perform app.log_activity(new.set_id, new.created_by, 'posted an announcement', 'announcement', new.id, new.title,
        case when new.department_id is not null then v_base || '/departments/' || new.department_id || '/announcements'
             else v_base || '/community/announcements' end,
        'megaphone', new.department_id, new.group_id);
    end if;

  elsif tg_table_name = 'events' then
    -- Private (invite-only) events are never shown.
    if new.status in ('open', 'scheduled', 'published') and new.visibility = 'public'
       and (tg_op = 'INSERT' or old.status in ('draft', 'cancelled')) then
      perform app.log_activity(new.set_id, new.created_by, 'created an event', 'event', new.id, new.title,
        v_base || '/events/' || new.id, 'calendar', new.department_id, new.group_id);
    end if;

  elsif tg_table_name = 'polls' then
    if new.status = 'open' and (tg_op = 'INSERT' or old.status is distinct from 'open') then
      perform app.log_activity(new.set_id, new.created_by, 'started a poll', 'poll', new.id, new.question,
        v_base || '/community/polls/' || new.id, 'poll', new.department_id, new.group_id, new.channel_id);
    end if;

  elsif tg_table_name = 'quizzes' then
    if new.status = 'open' and (tg_op = 'INSERT' or old.status is distinct from 'open') then
      perform app.log_activity(new.set_id, new.created_by, 'opened a quiz', 'quiz', new.id, new.title,
        v_base || '/community/quizzes/' || new.id, 'quiz', new.department_id);
    end if;

  elsif tg_table_name = 'elections' then
    if tg_op = 'UPDATE' and old.stage is distinct from new.stage and new.stage in ('nominations', 'voting', 'published') then
      perform app.log_activity(new.set_id,
        case when new.stage = 'published' then coalesce(new.published_by, new.created_by) else new.created_by end,
        case new.stage when 'nominations' then 'opened nominations for' when 'voting' then 'opened voting in' else 'published the results of' end,
        'election', new.id, new.title, v_base || '/elections/' || new.id,
        case when new.stage = 'published' then 'trophy' else 'vote' end, new.department_id);
    end if;

  elsif tg_table_name = 'albums' then
    if tg_op = 'INSERT' and new.visibility in ('public', 'set_members', 'department', 'groups') then
      perform app.log_activity(new.set_id, new.created_by, 'created an album', 'album', new.id, new.title,
        v_base || '/resources/albums/' || new.id, 'photo', new.department_id, new.group_id);
    end if;

  elsif tg_table_name = 'documents' then
    if new.status = 'approved' and new.visibility in ('public', 'set_members', 'department', 'groups')
       and (tg_op = 'INSERT' or old.status is distinct from 'approved') then
      perform app.log_activity(new.set_id, new.uploaded_by, 'shared a document', 'document', new.id, new.title,
        v_base || '/resources/documents', 'document', new.department_id, new.group_id);
    end if;

  elsif tg_table_name = 'useful_links' then
    if new.status = 'approved' and (tg_op = 'INSERT' or old.status is distinct from 'approved') then
      perform app.log_activity(new.set_id, new.created_by, 'shared a link', 'link', new.id, new.title,
        v_base || '/resources/links', 'link', new.department_id);
    end if;
  end if;
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['set_memberships','exco_appointments','announcements','events','polls','quizzes','elections','albums','documents','useful_links'] loop
    execute format('drop trigger if exists trg_activity on public.%I', t);
    execute format('create trigger trg_activity after insert or update on public.%I for each row execute function app.trg_activity()', t);
  end loop;
end $$;

-- Backfill joins that were never logged, at the time they happened.
insert into activity_feed (set_id, actor_id, verb, object_type, object_id, icon, href, created_at)
select m.set_id, m.user_id, 'joined the set', 'membership', m.id, 'user-plus',
       '/s/' || m.set_id || '/people/' || m.id, coalesce(m.joined_at, m.created_at)
  from set_memberships m
 where m.status = 'active'
   and not exists (select 1 from activity_feed a where a.object_id = m.id and a.verb = 'joined the set');

update activity_feed a set href = '/s/' || a.set_id || '/people/' || a.object_id
 where a.verb = 'joined the set' and a.href is null and a.object_id is not null;

-- Backfill what's already there, with its scope.
insert into activity_feed (set_id, actor_id, verb, object_type, object_id, object_label, href, icon, created_at, department_id, group_id)
select e.set_id, e.created_by, 'created an event', 'event', e.id, left(e.title, 160), '/s/' || e.set_id || '/events/' || e.id, 'calendar', e.created_at, e.department_id, e.group_id
  from events e where e.visibility = 'public' and e.status in ('open','scheduled','published')
   and not exists (select 1 from activity_feed a where a.object_id = e.id);
insert into activity_feed (set_id, actor_id, verb, object_type, object_id, object_label, href, icon, created_at, department_id, group_id, channel_id)
select p.set_id, p.created_by, 'started a poll', 'poll', p.id, left(p.question, 160), '/s/' || p.set_id || '/community/polls/' || p.id, 'poll', coalesce(p.opens_at, p.created_at), p.department_id, p.group_id, p.channel_id
  from polls p where p.status in ('open','closed','published')
   and not exists (select 1 from activity_feed a where a.object_id = p.id);
insert into activity_feed (set_id, actor_id, verb, object_type, object_id, object_label, href, icon, created_at, department_id)
select q.set_id, q.created_by, 'opened a quiz', 'quiz', q.id, left(q.title, 160), '/s/' || q.set_id || '/community/quizzes/' || q.id, 'quiz', coalesce(q.opens_at, q.created_at), q.department_id
  from quizzes q where q.status in ('open','closed','published')
   and not exists (select 1 from activity_feed a where a.object_id = q.id);
insert into activity_feed (set_id, actor_id, verb, object_type, object_id, object_label, href, icon, created_at, department_id)
select p.set_id, m.user_id, 'took office as', 'exco_appointment', ea.id, p.name, '/s/' || p.set_id || '/excos', 'exco', coalesce(ea.responded_at, ea.created_at), p.department_id
  from exco_appointments ea join exco_positions p on p.id = ea.position_id join set_memberships m on m.id = ea.membership_id
 where ea.status = 'accepted'
   and not exists (select 1 from activity_feed a where a.object_id = ea.id);
