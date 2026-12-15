import { cache } from "react";

export interface InvitePreview {
  set_name: string;
  institution_name: string;
  graduation_year: number;
  department_name: string | null;
  member_count: number;
  is_valid: boolean;
}

/**
 * The public facts about an invite, read without a session (link previews are
 * fetched by WhatsApp's servers, which are never signed in). Uses the same
 * preview_invite function the invite page uses.
 */
export const getInvitePreview = cache(async (token: string): Promise<InvitePreview | null> => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key || !token || token.length > 128) return null;
  try {
    const res = await fetch(`${url}/rest/v1/rpc/preview_invite`, {
      method: "POST",
      headers: { apikey: key, "Content-Type": "application/json" },
      body: JSON.stringify({ p_token: token }),
      next: { revalidate: 3600 },
    });
    if (!res.ok) return null;
    const data = await res.json();
    const row = Array.isArray(data) ? data[0] : data;
    return (row ?? null) as InvitePreview | null;
  } catch {
    return null;
  }
});
