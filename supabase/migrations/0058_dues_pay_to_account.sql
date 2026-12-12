-- 0058: each due names the account members pay it into.
-- dues.account_id already exists; existing dues get the set's primary active
-- account (or its first active one), which is what members were shown before.
update dues d
   set account_id = (
     select fa.id from finance_accounts fa
      where fa.set_id = d.set_id and fa.department_id is null and fa.is_active
      order by fa.is_primary desc, fa.created_at
      limit 1)
 where d.account_id is null;
