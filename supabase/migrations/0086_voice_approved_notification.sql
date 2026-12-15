-- 0086: Brand voice (no exclamation marks, sentence case) in the
-- "membership approved" notification. Same function, new wording only.
create or replace function app.trg_notify_membership_approved()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'app', 'extensions'
as $function$
begin
  begin
    perform app.notify_user(
      new.user_id, new.set_id, new.department_id, 'membership.approved',
      'You''re in',
      'Your membership has been approved. Welcome to the set.',
      '/s/' || new.set_id::text,
      'check', 'high', new.approved_by, 'set_memberships', new.id, 'admin_actions'
    );
  exception when others then
    raise warning 'trg_notify_membership_approved failed: %', sqlerrm;
  end;
  return null;
end $function$;
