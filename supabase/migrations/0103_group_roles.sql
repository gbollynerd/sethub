-- 0103: more titles for groups and committees (src/lib/group-roles.ts has the labels).
-- Chair, vice chair, coordinator, secretary and admin moderate the group's channel.
-- The other titles carry no extra access.
alter table group_members drop constraint if exists group_members_role_check;
alter table group_members add constraint group_members_role_check check (role in (
  'chair','vice_chair','coordinator','assistant_coordinator','secretary','assistant_secretary',
  'treasurer','financial_secretary','auditor','publicity_secretary','organising_secretary',
  'welfare_officer','logistics_officer','technical_officer','legal_adviser','adviser','patron',
  'admin','member'));

do $$
declare d text; n text; f record; v_audit int := 0;
begin
  d := pg_get_functiondef('app.sync_group_channel_member(uuid,uuid)'::regprocedure);
  n := replace(d, 'v_role in (''chair'', ''secretary'', ''admin'')', 'v_role in (''chair'', ''vice_chair'', ''coordinator'', ''secretary'', ''admin'')');
  if n = d then raise exception '0103: sync_group_channel_member has changed'; end if;
  execute n;

  -- The audit log reads "vice chair", not "vice_chair".
  for f in select p.oid from pg_proc p join pg_namespace s on s.oid = p.pronamespace
            where s.nspname = 'app' and p.prosrc like '%''Group role changed to '' || (n->>''role'')%' loop
    d := pg_get_functiondef(f.oid);
    d := replace(d, '''Group role changed to '' || (n->>''role'')', '''Group role changed to '' || replace(n->>''role'', ''_'', '' '')');
    d := replace(d, '''Added to the group as '' || (r->>''role'')', '''Added to the group as '' || replace(r->>''role'', ''_'', '' '')');
    execute d;
    v_audit := v_audit + 1;
  end loop;
  if v_audit <> 1 then raise exception '0103: audit trigger has changed'; end if;
end $$;
