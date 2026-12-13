-- ============================================================================
-- SetHub — 0070 FINANCE REPORTS FIX
--
-- * monthly_cashflow groups by department too, so a month with department
--   entries appeared more than once on Reports and the Finances overview.
--   set_monthly_cashflow gives one row per set per month and runs with the
--   viewer's own permissions (security_invoker), so ledger RLS applies.
-- * finance_export_data('full_report') now honours the date range and the
--   department, and returns opening balance, period totals, closing balance,
--   payments by method and outstanding dues. Other scopes are unchanged.
-- ============================================================================

create or replace view public.set_monthly_cashflow with (security_invoker = true) as
select set_id,
       date_trunc('month', occurred_on)::date as month,
       coalesce(sum(amount) filter (where direction = 'income'), 0)  as income,
       coalesce(sum(amount) filter (where direction = 'expense'), 0) as expense
  from public.ledger_entries
 group by set_id, date_trunc('month', occurred_on)::date;

grant select on public.set_monthly_cashflow to authenticated;

create or replace function public.finance_full_report(p_set_id uuid, p_from date, p_to date, p_department_id uuid)
returns jsonb language sql stable security definer set search_path = public, app as $$
  with le as (
    select * from ledger_entries
     where set_id = p_set_id
       and (p_department_id is null or department_id = p_department_id)
  ),
  inp as (
    select * from le
     where (p_from is null or occurred_on >= p_from)
       and (p_to is null or occurred_on <= p_to)
  ),
  opening as (
    select coalesce(sum(case when direction = 'income' then amount else -amount end), 0) as v
      from le where p_from is not null and occurred_on < p_from
  ),
  tot as (
    select coalesce(sum(amount) filter (where direction = 'income'), 0)  as income,
           coalesce(sum(amount) filter (where direction = 'expense'), 0) as expense,
           count(*) as entries
      from inp
  )
  select jsonb_build_object(
    'period', jsonb_build_object('from', p_from, 'to', p_to),
    'summary', (select jsonb_build_object(
        'opening_balance', o.v,
        'total_income', t.income,
        'total_expense', t.expense,
        'net', t.income - t.expense,
        'closing_balance', o.v + t.income - t.expense,
        'balance', o.v + t.income - t.expense,
        'entries', t.entries) from opening o, tot t),
    'monthly', (select coalesce(jsonb_agg(to_jsonb(m) order by m.month), '[]'::jsonb) from (
        select date_trunc('month', occurred_on)::date as month,
               coalesce(sum(amount) filter (where direction = 'income'), 0) as income,
               coalesce(sum(amount) filter (where direction = 'expense'), 0) as expense
          from inp group by 1) m),
    'by_category', (select coalesce(jsonb_agg(to_jsonb(c) order by c.direction desc, c.total desc), '[]'::jsonb) from (
        select coalesce(fc.name, 'Uncategorised') as category, inp.direction::text as direction,
               sum(inp.amount) as total, count(*) as entries
          from inp left join finance_categories fc on fc.id = inp.category_id
         group by 1, 2) c),
    'payments_by_method', (select coalesce(jsonb_agg(to_jsonb(p) order by p.total desc), '[]'::jsonb) from (
        select replace(p.method::text, '_', ' ') as method, count(*) as payments, sum(p.amount) as total
          from payments p
         where p.set_id = p_set_id and p.status = 'confirmed'
           and (p_department_id is null or p.department_id = p_department_id)
           and (p_from is null or p.paid_at::date >= p_from)
           and (p_to is null or p.paid_at::date <= p_to)
         group by 1) p),
    'dues', (select coalesce(jsonb_agg(to_jsonb(d) order by d.due_date desc nulls last), '[]'::jsonb) from (
        select d.title, d.period_label, d.due_date,
               coalesce(sum(a.amount_due), 0)  as expected_total,
               coalesce(sum(a.amount_paid), 0) as collected_total,
               coalesce(sum(greatest(a.balance, 0)), 0) as outstanding,
               count(a.id) as assigned_count,
               count(a.id) filter (where a.balance <= 0) as paid_count
          from dues d
          left join dues_assignments a on a.dues_id = d.id
         where d.set_id = p_set_id
           and (p_department_id is null or d.department_id = p_department_id)
         group by d.id) d)
  );
$$;
revoke all on function public.finance_full_report(uuid, date, date, uuid) from public, anon, authenticated;

create or replace function public.finance_export_data(p_set_id uuid, p_scope text, p_from date default null, p_to date default null, p_department_id uuid default null)
returns jsonb language plpgsql stable security definer set search_path = public, app as $$
declare v jsonb;
begin
  if not app.has_perm(p_set_id, 'finance.export', p_department_id) then
    raise exception 'you do not have permission to export financial data';
  end if;

  if p_scope = 'ledger' then
    select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) into v from (
      select le.occurred_on, le.direction, le.amount, le.currency, le.description,
             fc.name as category, fa.name as account, le.source_type, sd.name as department
        from ledger_entries le
        left join finance_categories fc on fc.id = le.category_id
        left join finance_accounts fa on fa.id = le.account_id
        left join set_departments sd on sd.id = le.department_id
       where le.set_id = p_set_id
         and (p_department_id is null or le.department_id = p_department_id)
         and (p_from is null or le.occurred_on >= p_from)
         and (p_to is null or le.occurred_on <= p_to)
       order by le.occurred_on desc) x;
  elsif p_scope = 'payments' then
    select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) into v from (
      select p.paid_at::date as date, pr.display_name as member, p.amount, p.currency,
             p.method, p.status, p.reference, d.title as dues, p.note
        from payments p
        left join set_memberships m on m.id = p.membership_id
        left join profiles pr on pr.id = m.user_id
        left join dues d on d.id = p.dues_id
       where p.set_id = p_set_id
         and (p_department_id is null or p.department_id = p_department_id)
         and (p_from is null or p.paid_at::date >= p_from)
         and (p_to is null or p.paid_at::date <= p_to)
       order by p.paid_at desc) x;
  elsif p_scope = 'dues' then
    select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) into v from (
      select d.title, d.period_label, d.due_date, pr.display_name as member,
             a.amount_due, a.amount_paid, a.balance, a.status
        from dues_assignments a
        join dues d on d.id = a.dues_id
        join set_memberships m on m.id = a.membership_id
        join profiles pr on pr.id = m.user_id
       where d.set_id = p_set_id
         and (p_department_id is null or d.department_id = p_department_id)
       order by d.due_date desc, pr.display_name) x;
  elsif p_scope = 'expenses' then
    select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) into v from (
      select e.spent_on, e.title, e.amount, e.currency, e.vendor, e.status,
             fc.name as category, pr.display_name as recorded_by
        from expenses e
        left join finance_categories fc on fc.id = e.category_id
        left join profiles pr on pr.id = e.recorded_by
       where e.set_id = p_set_id
         and (p_department_id is null or e.department_id = p_department_id)
         and (p_from is null or e.spent_on >= p_from)
         and (p_to is null or e.spent_on <= p_to)
       order by e.spent_on desc) x;
  elsif p_scope = 'donations' then
    select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) into v from (
      select p.paid_at::date as date, c.title as campaign,
             case when p.is_anonymous then 'Anonymous' else coalesce(pr.display_name, p.payer_name) end as donor,
             p.amount, p.currency, p.status
        from payments p
        join donation_campaigns c on c.id = p.campaign_id
        left join set_memberships m on m.id = p.membership_id
        left join profiles pr on pr.id = m.user_id
       where p.set_id = p_set_id
         and (p_from is null or p.paid_at::date >= p_from)
         and (p_to is null or p.paid_at::date <= p_to)
       order by p.paid_at desc) x;
  elsif p_scope = 'members' then
    select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) into v from (
      select pr.display_name as name, pr.email, m.nickname, m.course, m.class_arm,
             sd.name as department, m.status, m.joined_at::date as joined,
             coalesce((select sum(a.balance) from dues_assignments a
                        where a.membership_id = m.id and a.balance > 0),0) as outstanding
        from set_memberships m
        join profiles pr on pr.id = m.user_id
        left join set_departments sd on sd.id = m.department_id
       where m.set_id = p_set_id
         and (p_department_id is null or m.department_id = p_department_id)
       order by pr.display_name) x;
  elsif p_scope = 'full_report' then
    v := public.finance_full_report(p_set_id, p_from, p_to, p_department_id);
  else
    raise exception 'unknown export scope: %', p_scope;
  end if;

  return coalesce(v, '[]'::jsonb);
end $$;
