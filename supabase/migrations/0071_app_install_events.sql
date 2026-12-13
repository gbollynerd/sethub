-- ============================================================================
-- SetHub — 0071 APP INSTALL EVENTS
-- Light analytics for the install prompt: was it shown, dismissed, did people
-- install, and do they open the installed app. One row per event; members can
-- only add their own rows. Platform admins can read everything to see what works
-- (e.g. how many people arrive from WhatsApp's built-in browser).
-- ============================================================================
create table if not exists public.app_install_events (
  id          bigint generated always as identity primary key,
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  event       text not null check (event in (
                'prompt_shown', 'prompt_opened', 'prompt_dismissed', 'install_clicked',
                'installed', 'opened_installed', 'open_in_browser', 'notifications_on')),
  os          text check (char_length(os) <= 20),
  browser     text check (char_length(browser) <= 20),
  in_app      text check (char_length(in_app) <= 20),
  created_at  timestamptz not null default now()
);
create index if not exists app_install_events_event_idx on public.app_install_events (event, created_at desc);

alter table public.app_install_events enable row level security;
drop policy if exists app_install_events_insert_own on public.app_install_events;
create policy app_install_events_insert_own on public.app_install_events
  for insert to authenticated with check (user_id = auth.uid());
drop policy if exists app_install_events_read on public.app_install_events;
create policy app_install_events_read on public.app_install_events
  for select to authenticated using (user_id = auth.uid() or app.is_platform_admin());
grant insert, select on public.app_install_events to authenticated;
