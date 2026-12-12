-- 0051: dues reminders that count honestly and can't be spammed.
--
-- send_dues_reminders(due, [members]) now:
--   * counts and stamps only people who actually got a notification (not the
--     sender, nor anyone who turned dues notifications off or muted the set);
--   * for "remind everyone owing", skips anyone reminded in the last 24 hours,
--     so a double click doesn't notify people twice (a reminder to one person
--     from their row still goes straight away);
--   * links the reminder to the member's My dues & payments page, where they
--     can see the balance and where to pay.

create or replace function public.send_dues_reminders(p_dues_id uuid, p_membership_ids uuid[] default null)
returns integer language plpgsql security definer set search_path = public, app, extensions as $$
declare
  v_set_id uuid;
  v_department_id uuid;
  v_title text;
  v_currency text;
  v_count int := 0;
  r record;
begin
  select set_id, department_id, title, currency
    into v_set_id, v_department_id, v_title, v_currency
  from dues where id = p_dues_id;

  if v_set_id is null then
    raise exception 'That due no longer exists.';
  end if;

  if not app.has_perm(v_set_id, 'finance.dues_manage', v_department_id) then
    raise exception 'You don''t have permission to send reminders for this due.';
  end if;

  for r in
    select a.id, a.balance, sm.user_id
    from dues_assignments a
    join set_memberships sm on sm.id = a.membership_id and sm.status = 'active'
    where a.dues_id = p_dues_id
      and a.status in ('pending', 'partial')
      and a.balance > 0
      and sm.user_id <> auth.uid()
      and (
        (p_membership_ids is not null and a.membership_id = any (p_membership_ids))
        or (p_membership_ids is null
            and (a.last_reminder_at is null or a.last_reminder_at < now() - interval '24 hours'))
      )
  loop
    begin
      perform app.notify_user(
        r.user_id, v_set_id, v_department_id, 'dues.reminder', v_title,
        'A payment of ' || trim(to_char(r.balance, 'FM999,999,999,990.00')) || ' ' ||
          coalesce(v_currency, 'NGN') || ' is still outstanding.',
        '/s/' || v_set_id::text || '/finances/my-dues',
        'bell', 'normal', auth.uid(), 'dues_assignments', r.id, 'dues'
      );
      -- notify_user stays quiet for people who opted out; only count real ones.
      if exists (
        select 1 from notifications
         where source_type = 'dues_assignments' and source_id = r.id
           and kind = 'dues.reminder' and created_at = now()
      ) then
        update dues_assignments
           set last_reminder_at = now(), reminder_count = reminder_count + 1
         where id = r.id;
        v_count := v_count + 1;
      end if;
    exception when others then
      raise warning 'send_dues_reminders failed for assignment %: %', r.id, sqlerrm;
    end;
  end loop;

  return v_count;
end $$;
