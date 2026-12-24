-- 0104: a SetHub admin who used to be in a set stays out of sight there. Their
-- old membership row (kept so past messages and cards still have a sender) is
-- readable only by themselves and by admins who manage sets. Only 'left': a set's
-- own managers must still see, and be able to change, anyone they remove or suspend.
drop policy if exists set_memberships_select on public.set_memberships;
create policy set_memberships_select on public.set_memberships for select to authenticated using (
  user_id = (select auth.uid())
  or app.is_platform_admin()
  or (app.is_set_member(set_id) and (status <> 'left' or not app.is_platform_team(user_id)))
);
