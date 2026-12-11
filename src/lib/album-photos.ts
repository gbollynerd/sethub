import type { SupabaseClient } from "@supabase/supabase-js";

/** Signed URLs (1 hour) for private album photos, keyed by storage path. */
export async function signAlbumPaths(supabase: SupabaseClient, paths: string[]) {
  const out = new Map<string, string>();
  const unique = [...new Set(paths.filter(Boolean))];
  if (!unique.length) return out;
  const { data } = await supabase.storage.from("albums").createSignedUrls(unique, 3600);
  for (const row of data ?? []) {
    if (row.path && row.signedUrl) out.set(row.path, row.signedUrl);
  }
  return out;
}
