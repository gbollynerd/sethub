-- 0049: position, zoom and crop for header photos.
--
-- cover_position = { "x": 0-100, "y": 0-100, "zoom": 1-3 }: the photo's focal
-- point (kept in view at every screen width) and how far it's zoomed in.
-- Null means centred at 100%. Used by event headers and profile covers.

alter table events   add column if not exists cover_position jsonb;
alter table profiles add column if not exists cover_position jsonb;

create or replace function app.valid_cover_position(p jsonb)
returns boolean language sql immutable as $$
  select p is null or (
    jsonb_typeof(p) = 'object'
    and jsonb_typeof(p->'x') = 'number' and (p->>'x')::numeric between 0 and 100
    and jsonb_typeof(p->'y') = 'number' and (p->>'y')::numeric between 0 and 100
    and jsonb_typeof(p->'zoom') = 'number' and (p->>'zoom')::numeric between 1 and 3
  );
$$;

alter table events drop constraint if exists events_cover_position_check;
alter table events add constraint events_cover_position_check check (app.valid_cover_position(cover_position));
alter table profiles drop constraint if exists profiles_cover_position_check;
alter table profiles add constraint profiles_cover_position_check check (app.valid_cover_position(cover_position));
