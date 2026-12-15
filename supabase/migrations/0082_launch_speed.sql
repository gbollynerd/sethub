-- 0082: launch speed pass (public launch plan, "Infrastructure and scale").
--
-- 1. Index every foreign key in public that has no index starting with its
--    columns (advisor "unindexed_foreign_keys"). RLS checks and cascades join
--    through these on every row.
-- 2. Merge overlapping permissive RLS policies (advisor
--    "multiple_permissive_policies"): on every table where two or more
--    permissive policies apply to the same command for signed-in users, they
--    are replaced by exactly one policy per command whose condition is the OR
--    of the old ones. Postgres already ORs permissive policies, so access is
--    unchanged; it just evaluates one expression instead of several.
--      SELECT / DELETE: USING  = OR of the USING clauses
--      INSERT:          CHECK  = OR of each policy's CHECK (or USING if none)
--      UPDATE:          USING  = OR of USING; CHECK = OR of CHECK-or-USING
--    Policies that were TO public on these tables become TO authenticated:
--    every one of them depends on membership / admin checks that are false
--    for signed-out callers, so nothing anon could do is lost.
--    The originals are kept in app.policy_backup_0082 for rollback.
-- Unused indexes are left alone until real launch traffic confirms them.

-- 1 ─────────────────────────────────────────────────────────────────────────
do $$
declare r record; v_name text;
begin
  for r in
    select c.conrelid::regclass as tbl, cl.relname, c.conname,
           array_agg(a.attname order by k.ord) as cols,
           string_agg(quote_ident(a.attname), ', ' order by k.ord) as col_list
      from pg_constraint c
      join pg_class cl on cl.oid = c.conrelid
      join pg_namespace n on n.oid = cl.relnamespace
      cross join lateral unnest(c.conkey) with ordinality k(attnum, ord)
      join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.attnum
     where c.contype = 'f' and n.nspname = 'public'
       and not exists (
         select 1 from pg_index i
          where i.indrelid = c.conrelid
            and (i.indkey::int2[])[0:array_length(c.conkey, 1) - 1] = c.conkey)
     group by c.conrelid, cl.relname, c.conname
  loop
    v_name := left('idx_' || r.relname || '_' || array_to_string(r.cols, '_'), 60);
    if exists (select 1 from pg_class where relname = v_name) then
      v_name := left(v_name, 52) || '_' || substr(md5(r.conname), 1, 7);
    end if;
    execute format('create index if not exists %I on %s (%s)', v_name, r.tbl, r.col_list);
  end loop;
end $$;

-- 2 ─────────────────────────────────────────────────────────────────────────
create table if not exists app.policy_backup_0082 as
  select now() as saved_at, * from pg_policies where false;
revoke all on app.policy_backup_0082 from anon, authenticated;

do $$
declare
  t record; c text; v_using text; v_check text; v_sql text; v_any boolean;
begin
  for t in
    -- tables where some command has >1 permissive policy reaching authenticated
    select distinct p.tablename
      from pg_policies p
      cross join lateral (values ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE')) cmds(c)
     where p.schemaname = 'public' and p.permissive = 'PERMISSIVE'
       and (p.roles && array['authenticated', 'public']::name[])
       and (p.cmd = cmds.c or p.cmd = 'ALL')
     group by p.tablename, cmds.c
    having count(*) > 1
  loop
    insert into app.policy_backup_0082
      select now(), * from pg_policies
       where schemaname = 'public' and tablename = t.tablename and permissive = 'PERMISSIVE';

    -- build merged expressions before dropping anything
    create temp table if not exists _merge (cmd text, using_expr text, check_expr text) on commit drop;
    truncate _merge;
    foreach c in array array['SELECT', 'INSERT', 'UPDATE', 'DELETE'] loop
      select string_agg('(' || coalesce(qual, 'true') || ')', ' or ') filter (where c <> 'INSERT'),
             string_agg('(' || coalesce(with_check, qual, 'true') || ')', ' or ') filter (where c in ('INSERT', 'UPDATE')),
             count(*) > 0
        into v_using, v_check, v_any
        from pg_policies
       where schemaname = 'public' and tablename = t.tablename and permissive = 'PERMISSIVE'
         and (roles && array['authenticated', 'public']::name[])
         and (cmd = c or cmd = 'ALL');
      if v_any then insert into _merge values (c, v_using, v_check); end if;
    end loop;

    for v_sql in
      select format('drop policy %I on public.%I', policyname, tablename)
        from pg_policies
       where schemaname = 'public' and tablename = t.tablename and permissive = 'PERMISSIVE'
         and (roles && array['authenticated', 'public']::name[])
    loop
      execute v_sql;
    end loop;

    for c, v_using, v_check in select cmd, using_expr, check_expr from _merge loop
      v_sql := format('create policy %I on public.%I as permissive for %s to authenticated',
                      t.tablename || '_' || lower(c), t.tablename, c);
      if c in ('SELECT', 'DELETE') then v_sql := v_sql || format(' using (%s)', v_using);
      elsif c = 'INSERT' then v_sql := v_sql || format(' with check (%s)', v_check);
      else v_sql := v_sql || format(' using (%s) with check (%s)', v_using, v_check);
      end if;
      execute v_sql;
    end loop;
  end loop;
end $$;
