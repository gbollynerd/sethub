-- ============================================================================
-- SetHub — 0029 ENABLE REALTIME
-- The chat view and notification bell subscribe to postgres_changes, but the
-- supabase_realtime publication had no tables, so nothing ever streamed:
-- new messages and notifications only appeared after a refresh.
-- RLS still applies to realtime: people only receive rows they can select.
-- ============================================================================
do $$
declare t text;
begin
  foreach t in array array['messages','message_reactions','notifications','channel_members'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
