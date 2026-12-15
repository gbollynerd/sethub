-- 0087: SetHub admins manage school crests from /platform/schools.
--
-- Crests live in the public branding bucket under schools/<institution id>/.
-- Only platform admins can upload, replace or remove them there. Set admins'
-- existing upload rule (files under their own set's folder) is unchanged.
-- Editing the institutions table itself is already limited to platform admins.

drop policy if exists "branding school crests write" on storage.objects;
create policy "branding school crests write" on storage.objects for insert to authenticated
  with check (bucket_id = 'branding' and (storage.foldername(name))[1] = 'schools' and app.is_platform_admin());

drop policy if exists "branding school crests update" on storage.objects;
create policy "branding school crests update" on storage.objects for update to authenticated
  using (bucket_id = 'branding' and (storage.foldername(name))[1] = 'schools' and app.is_platform_admin())
  with check (bucket_id = 'branding' and (storage.foldername(name))[1] = 'schools' and app.is_platform_admin());

drop policy if exists "branding school crests delete" on storage.objects;
create policy "branding school crests delete" on storage.objects for delete to authenticated
  using (bucket_id = 'branding' and (storage.foldername(name))[1] = 'schools' and app.is_platform_admin());
