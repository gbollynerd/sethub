import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { cookies } from "next/headers";
import { REMEMBER_COOKIE, applyRemember, rememberFromCookie } from "@/lib/remember";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

/**
 * Request-scoped Supabase client for Server Components, Actions and Handlers.
 * `remember` overrides the device's "keep me signed in" cookie (used by the
 * login action, which sets that cookie in the same request).
 */
export async function createClient(opts: { remember?: boolean } = {}) {
  const cookieStore = await cookies();
  const remember = opts.remember ?? rememberFromCookie(cookieStore.get(REMEMBER_COOKIE)?.value);

  return createServerClient(url, anon, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet: Array<{ name: string; value: string; options?: CookieOptions }>) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, applyRemember(options, remember, value)),
          );
        } catch {
          // Called from a Server Component — middleware refreshes the session
          // instead, so this is safe to swallow.
        }
      },
    },
  });
}

/**
 * Service-role client. Server-only, bypasses RLS — use it exclusively for
 * trusted background work (integration delivery, webhooks, exports) and never
 * with values that came straight from a request body.
 */
export async function createAdminClient() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not configured");

  const { createClient: createSupabaseClient } = await import("@supabase/supabase-js");
  return createSupabaseClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
