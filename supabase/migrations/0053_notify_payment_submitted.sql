-- 0053: tell the people who confirm payments that one is waiting.
--
-- Before this, a member's recorded payment sat as "Awaiting confirmation"
-- until a treasurer happened to open Payments. Now everyone who can confirm
-- payments in that set (and the owner) gets an in-app notification linking
-- straight to it. Respects their notification settings (payments). Never
-- blocks recording the payment.

create or replace function app.trg_notify_payment_submitted()
returns trigger language plpgsql security definer set search_path = public, app, extensions as $$
declare
  v_payer uuid;
  v_name text;
  v_title text;
  r record;
begin
  if new.status <> 'submitted' then return null; end if;

  select m.user_id, coalesce(p.display_name, 'A member')
    into v_payer, v_name
    from set_memberships m join profiles p on p.id = m.user_id
   where m.id = new.membership_id;
  select title into v_title from dues where id = new.dues_id;

  for r in
    select m.user_id
      from set_memberships m
     where m.set_id = new.set_id and m.status = 'active'
       and m.user_id is distinct from v_payer
       and (app.is_set_owner(new.set_id, m.user_id)
            or app.has_perm(new.set_id, 'finance.payments_confirm', new.department_id, m.user_id))
  loop
    perform app.notify_user(
      r.user_id, new.set_id, new.department_id, 'payment.submitted',
      'Payment to confirm',
      v_name || ' recorded ' || trim(to_char(new.amount, 'FM999,999,999,990.00')) || ' ' || coalesce(new.currency, 'NGN')
        || coalesce(' for ' || v_title, '') || '. Check it against the bank statement.',
      '/s/' || new.set_id::text || '/finances/payments/' || new.id::text,
      'wallet', 'normal', v_payer, 'payments', new.id, 'payments'
    );
  end loop;
  return null;
exception when others then
  raise warning 'trg_notify_payment_submitted failed: %', sqlerrm;
  return null;
end $$;

drop trigger if exists trg_notify_payment_submitted on payments;
create trigger trg_notify_payment_submitted after insert on payments
  for each row execute function app.trg_notify_payment_submitted();
