-- 0089: one button to remind everyone who still owes, each about only their
-- own outstanding dues and levies; plus who may press it.
--
-- * New permission finance.dues_remind ("Send dues reminders"). Granted to
--   every role that can already manage dues (admin, owner, financial
--   secretary) and to the Treasurer, who can't create dues but should be able
--   to chase them. Admins can give it to any other role from Roles.
-- * send_all_dues_reminders(set): one notification per member listing just
--   the dues they still owe, net of payments they've recorded that are
--   waiting for confirmation. Members reminded in the last 24 hours, people
--   with dues notifications off, and the sender are skipped.

insert into permissions (key, category, label, dept_scoped, sort_order)
values ('finance.dues_remind', 'Finance', 'Send dues reminders', false, 91)
on conflict (key) do nothing;

-- Existing sets: roles that manage dues, plus the Treasurer.
update set_roles
   set permissions = array_append(permissions, 'finance.dues_remind')
 where not ('finance.dues_remind' = any (permissions))
   and department_id is null
   and not is_owner_role
   and ('finance.dues_manage' = any (permissions) or key = 'treasurer');

-- New sets: patch the seed so the same roles get it from the start.
do $$
declare v_def text;
begin
  select pg_get_functiondef('app.seed_set_defaults(uuid,uuid)'::regprocedure) into v_def;
  if position('finance.dues_remind' in v_def) = 0 then
    v_def := replace(v_def, '''finance.dues_manage''', '''finance.dues_manage'',''finance.dues_remind''');
    v_def := replace(v_def,
      '''members.view'',''finance.view'',''finance.expenses_record'',''finance.expenses_approve''',
      '''members.view'',''finance.view'',''finance.dues_remind'',''finance.expenses_record'',''finance.expenses_approve''');
    execute v_def;
  end if;
end $$;

create or replace function public.send_all_dues_reminders(p_set_id uuid)
returns integer language plpgsql security definer set search_path = public, app, extensions as $$
declare
  v_count int := 0;
  v_now timestamptz := now();
  m record;
  v_lines text[];
  v_items int;
  v_body text;
begin
  if not (app.has_perm(p_set_id, 'finance.dues_remind') or app.has_perm(p_set_id, 'finance.dues_manage')) then
    raise exception 'You don''t have permission to send dues reminders in this set.';
  end if;

  for m in
    with owed as (
      select a.id, a.membership_id, sm.user_id, d.title, d.period_label, d.currency,
             greatest(a.balance - coalesce((
               select sum(p.amount) from payments p
                where p.assignment_id = a.id and p.status in ('submitted', 'pending')
             ), 0), 0) as left_to_pay,
             a.last_reminder_at,
             coalesce(a.due_date, d.due_date) as due_on
        from dues_assignments a
        join dues d on d.id = a.dues_id
        join set_memberships sm on sm.id = a.membership_id and sm.status = 'active'
       where d.set_id = p_set_id
         and d.status not in ('draft', 'cancelled')
         and a.status not in ('confirmed', 'waived', 'refunded')
         and a.balance > 0
         and sm.user_id <> auth.uid()
    )
    select membership_id, user_id,
           array_agg(id) as ids,
           array_agg(
             title || coalesce(' (' || period_label || ')', '') || ': ' ||
             trim(to_char(left_to_pay, 'FM999,999,999,990.00')) || ' ' || coalesce(currency, 'NGN')
             order by due_on nulls last, title
           ) as lines,
           count(*) as n
      from owed
     where left_to_pay > 0
     group by membership_id, user_id
    having max(last_reminder_at) is null or max(last_reminder_at) < v_now - interval '24 hours'
  loop
    begin
      v_items := m.n;
      v_lines := m.lines[1:4];
      v_body := 'You still owe ' || array_to_string(v_lines, '; ') ||
                case when v_items > 4 then '; and ' || (v_items - 4) || ' more' else '' end ||
                '. Tap to see where to pay.';
      perform app.notify_user(
        m.user_id, p_set_id, null, 'dues.reminder',
        case when v_items = 1 then 'Reminder: you have 1 due outstanding'
             else 'Reminder: you have ' || v_items || ' dues outstanding' end,
        v_body,
        '/s/' || p_set_id::text || '/finances/my-dues',
        'bell', 'normal', auth.uid(), 'set_memberships', m.membership_id, 'dues'
      );
      if exists (
        select 1 from notifications
         where source_type = 'set_memberships' and source_id = m.membership_id
           and kind = 'dues.reminder' and created_at = v_now
      ) then
        update dues_assignments
           set last_reminder_at = v_now, reminder_count = reminder_count + 1
         where id = any (m.ids);
        v_count := v_count + 1;
      end if;
    exception when others then
      raise warning 'send_all_dues_reminders failed for membership %: %', m.membership_id, sqlerrm;
    end;
  end loop;

  return v_count;
end $$;

revoke all on function public.send_all_dues_reminders(uuid) from public, anon;
grant execute on function public.send_all_dues_reminders(uuid) to authenticated;

-- The per-due button also opens to whoever may send reminders.
do $$
declare v_def text;
begin
  select pg_get_functiondef('public.send_dues_reminders(uuid,uuid[])'::regprocedure) into v_def;
  if position('finance.dues_remind' in v_def) = 0 then
    v_def := replace(v_def,
      'if not app.has_perm(v_set_id, ''finance.dues_manage'', v_department_id) then',
      'if not (app.has_perm(v_set_id, ''finance.dues_manage'', v_department_id) or app.has_perm(v_set_id, ''finance.dues_remind'')) then');
    execute v_def;
  end if;
end $$;
