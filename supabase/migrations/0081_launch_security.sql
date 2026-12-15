-- 0081: launch security pass (public launch plan, "Security and privacy").
--
-- 1. Signed-out visitors (anon) can no longer call 12 SECURITY DEFINER
--    functions. Only preview_invite (invite landing page) and push_public_key
--    stay public.
-- 2. New functions in public no longer get EXECUTE for anon/PUBLIC by default,
--    so this can't regress. Grant anon explicitly when a function must be public.
-- 3. Pin search_path on the four app.* helpers the advisor flagged.
-- 4. user_presence: a member can read only their own row (it is otherwise
--    reached only through touch_presence / set_online_members).
-- 5. The class WhatsApp group link moves out of sets.settings (readable by any
--    signed-in user on discoverable sets) into set_private_settings, readable
--    only by members. A trigger strips it from settings on every write, so
--    older code that still writes it there can't leak it again.
-- 6. get_quiz_play only returns questions while the quiz is open (or to hosts),
--    so members can't read a draft quiz's questions early.

-- 1 ─────────────────────────────────────────────────────────────────────────
revoke execute on function public.answer_quiz_question(uuid, uuid, uuid[], text) from anon, public;
revoke execute on function public.audit_category_counts(uuid, text, timestamptz, timestamptz) from anon, public;
revoke execute on function public.leave_department(uuid) from anon, public;
revoke execute on function public.mark_invite_prompt_seen(uuid, text) from anon, public;
revoke execute on function public.my_invite_prompt_seen(uuid) from anon, public;
revoke execute on function public.preview_quiz(uuid) from anon, public;
revoke execute on function public.quiz_overview(uuid) from anon, public;
revoke execute on function public.quiz_question_stats(uuid) from anon, public;
revoke execute on function public.quiz_standings(uuid, timestamptz) from anon, public;
revoke execute on function public.record_profile_view(uuid) from anon, public;
revoke execute on function public.start_quiz_attempt(uuid) from anon, public;
revoke execute on function public.your_people(uuid, integer) from anon, public;
-- keep signed-in access explicit
grant execute on function public.answer_quiz_question(uuid, uuid, uuid[], text) to authenticated;
grant execute on function public.audit_category_counts(uuid, text, timestamptz, timestamptz) to authenticated;
grant execute on function public.leave_department(uuid) to authenticated;
grant execute on function public.mark_invite_prompt_seen(uuid, text) to authenticated;
grant execute on function public.my_invite_prompt_seen(uuid) to authenticated;
grant execute on function public.preview_quiz(uuid) to authenticated;
grant execute on function public.quiz_overview(uuid) to authenticated;
grant execute on function public.quiz_question_stats(uuid) to authenticated;
grant execute on function public.quiz_standings(uuid, timestamptz) to authenticated;
grant execute on function public.record_profile_view(uuid) to authenticated;
grant execute on function public.start_quiz_attempt(uuid) to authenticated;
grant execute on function public.your_people(uuid, integer) to authenticated;

-- 2 ─────────────────────────────────────────────────────────────────────────
alter default privileges for role postgres in schema public revoke execute on functions from anon, public;

-- 3 ─────────────────────────────────────────────────────────────────────────
alter function app.set_logo(text, text, text) set search_path = '';
alter function app.money_label(numeric, text) set search_path = '';
alter function app.valid_cover_position(jsonb) set search_path = '';
alter function app.activity_dedupe() set search_path = public;

-- 4 ─────────────────────────────────────────────────────────────────────────
drop policy if exists user_presence_own on public.user_presence;
create policy user_presence_own on public.user_presence
  for select to authenticated using (user_id = (select auth.uid()));

-- 5 ─────────────────────────────────────────────────────────────────────────
create table if not exists public.set_private_settings (
  set_id uuid primary key references public.sets(id) on delete cascade,
  whatsapp_group_url text check (whatsapp_group_url is null or whatsapp_group_url ~* '^https://(chat\.whatsapp\.com|wa\.me|whatsapp\.com)/'),
  updated_at timestamptz not null default now()
);
alter table public.set_private_settings enable row level security;
revoke all on public.set_private_settings from anon;

create policy set_private_settings_select on public.set_private_settings
  for select to authenticated
  using (app.is_set_member(set_id) or (select app.is_platform_admin()));
create policy set_private_settings_insert on public.set_private_settings
  for insert to authenticated
  with check (app.is_set_owner(set_id) or app.has_perm(set_id, 'settings.manage'));
create policy set_private_settings_update on public.set_private_settings
  for update to authenticated
  using (app.is_set_owner(set_id) or app.has_perm(set_id, 'settings.manage'))
  with check (app.is_set_owner(set_id) or app.has_perm(set_id, 'settings.manage'));

create or replace function app.strip_private_settings()
returns trigger language plpgsql security definer set search_path = public as $$
declare v text;
begin
  if new.settings ? 'whatsappGroupUrl' then
    v := nullif(btrim(coalesce(new.settings->>'whatsappGroupUrl', '')), '');
    if v is not null and v !~* '^https://(chat\.whatsapp\.com|wa\.me|whatsapp\.com)/' then v := null; end if;
    insert into set_private_settings (set_id, whatsapp_group_url, updated_at)
    values (new.id, v, now())
    on conflict (set_id) do update set whatsapp_group_url = excluded.whatsapp_group_url, updated_at = now();
    new.settings := new.settings - 'whatsappGroupUrl';
  end if;
  return new;
end $$;

-- AFTER INSERT can't modify NEW, and BEFORE INSERT runs before the set row
-- exists (FK). So: BEFORE UPDATE strips; inserts are cleaned by a follow-up update.
drop trigger if exists sets_strip_private_settings on public.sets;
create trigger sets_strip_private_settings
  before update of settings on public.sets
  for each row execute function app.strip_private_settings();

create or replace function app.strip_private_settings_after_insert()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.settings ? 'whatsappGroupUrl' then
    update sets set settings = settings where id = new.id;  -- fires the BEFORE UPDATE strip
  end if;
  return null;
end $$;
drop trigger if exists sets_strip_private_settings_ins on public.sets;
create trigger sets_strip_private_settings_ins
  after insert on public.sets
  for each row execute function app.strip_private_settings_after_insert();

-- move existing links
update public.sets set settings = settings where settings ? 'whatsappGroupUrl';

-- 6 ─────────────────────────────────────────────────────────────────────────
create or replace function public.get_quiz_play(p_quiz uuid)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'app'
as $function$
declare q quizzes; v_member uuid; v_used int; v_questions jsonb; v_open boolean;
begin
  select * into q from quizzes where id = p_quiz;
  if not found then raise exception 'quiz not found'; end if;
  v_member := app.membership_id(q.set_id);
  if v_member is null then raise exception 'you are not an active member of this set'; end if;
  if q.department_id is not null and not app.is_department_member(q.department_id) then
    raise exception 'this quiz is for department members only';
  end if;

  v_open := q.status = 'open'
            and (q.opens_at is null or q.opens_at <= now())
            and (q.closes_at is null or q.closes_at > now());

  select count(*) into v_used from quiz_attempts
   where quiz_id = p_quiz and membership_id = v_member and submitted_at is not null;

  if v_open or app.can_host_quizzes(q.set_id) then
    select coalesce(jsonb_agg(jsonb_build_object(
             'id', qq.id, 'prompt', qq.prompt, 'kind', qq.kind, 'points', qq.points,
             'image_url', qq.image_url,
             'answers', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'label', a.label)
                                                   order by case when q.shuffle then random() else a.sort_order end)
                                    from quiz_answers a where a.question_id = qq.id), '[]'::jsonb))
             order by case when q.shuffle then random() else qq.sort_order end), '[]'::jsonb)
      into v_questions
      from quiz_questions qq where qq.quiz_id = p_quiz;
  else
    v_questions := '[]'::jsonb;
  end if;

  return jsonb_build_object(
    'is_open', v_open,
    'attempts_used', v_used,
    'attempts_allowed', q.attempts_allowed,
    'time_limit_s', q.time_limit_s,
    'question_time_s', q.question_time_s,
    'questions', v_questions);
end $function$;
