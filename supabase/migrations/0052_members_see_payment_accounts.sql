-- 0052: every member can see where to pay.
--
-- Payment accounts were readable only with finance.view, which the standard
-- member role doesn't have, so members never saw "Where to pay". Active
-- set-level accounts are meant to be shared with the whole set; department
-- accounts with that department's members. Inactive accounts stay visible to
-- finance officers only.

drop policy if exists finance_accounts_select on finance_accounts;
create policy finance_accounts_select on finance_accounts for select to authenticated
  using (
    app.has_perm(set_id, 'finance.view', department_id)
    or app.is_set_owner(set_id)
    or (is_active and department_id is null and app.is_set_member(set_id))
    or (is_active and department_id is not null and app.is_department_member(department_id))
  );
