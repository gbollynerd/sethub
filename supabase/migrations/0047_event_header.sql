-- 0047: customisable event headers.
--
-- 1. events.cover_style picks the header: one of the profile cover patterns
--    (brand, adire, sunset, ocean, gold, plum, forest, night) or 'photo',
--    which uses events.cover_url.
-- 2. People who can create or manage events in a set may upload header
--    photos to the public branding bucket under <set_id>/events/…, and
--    replace or remove the ones they uploaded.

alter table events add column if not exists cover_style text;
alter table events drop constraint if exists events_cover_style_check;
alter table events add constraint events_cover_style_check
  check (cover_style is null or cover_style in ('brand','adire','sunset','ocean','gold','plum','forest','night','photo'));

drop policy if exists "event header write" on storage.objects;
create policy "event header write" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'branding'
    and app.path_set_id(name) is not null
    and (storage.foldername(name))[2] = 'events'
    and (app.has_perm(app.path_set_id(name), 'events.create')
         or app.has_perm(app.path_set_id(name), 'events.manage'))
  );
