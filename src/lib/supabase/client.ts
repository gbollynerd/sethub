"use client";

import { createBrowserClient, type CookieOptions } from "@supabase/ssr";
import { REMEMBER_COOKIE, applyRemember, rememberFromCookie } from "@/lib/remember";

function readCookies(): Array<{ name: string; value: string }> {
  if (typeof document === "undefined" || !document.cookie) return [];
  return document.cookie.split(/;\s*/).filter(Boolean).map((pair) => {
    const i = pair.indexOf("=");
    const name = i < 0 ? pair : pair.slice(0, i);
    const raw = i < 0 ? "" : pair.slice(i + 1);
    let value = raw;
    try { value = decodeURIComponent(raw); } catch { /* keep raw */ }
    return { name, value };
  });
}

function writeCookie(name: string, value: string, options: CookieOptions = {}) {
  let c = `${name}=${encodeURIComponent(value)}; Path=${options.path ?? "/"}; SameSite=${options.sameSite === "strict" ? "Strict" : options.sameSite === "none" ? "None" : "Lax"}`;
  if (typeof options.maxAge === "number") c += `; Max-Age=${Math.floor(options.maxAge)}`;
  if (options.expires) c += `; Expires=${new Date(options.expires).toUTCString()}`;
  if (options.domain) c += `; Domain=${options.domain}`;
  if (options.secure || window.location.protocol === "https:") c += "; Secure";
  document.cookie = c;
}

type BrowserClient = ReturnType<typeof createBrowserClient>;

let cached: BrowserClient | null = null;

function realClient(): BrowserClient {
  if (cached) return cached;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !key) {
    throw new Error(
      "Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and " +
        "NEXT_PUBLIC_SUPABASE_ANON_KEY in your environment (locally in .env.local, " +
        "on Vercel under Project Settings → Environment Variables).",
    );
  }

  // Custom cookie I/O so "keep me signed in" also holds when the browser
  // refreshes the session token (the library would otherwise re-stamp 400 days).
  cached = createBrowserClient(url, key, {
    cookies: {
      getAll: () => readCookies(),
      setAll: (toSet: Array<{ name: string; value: string; options?: CookieOptions }>) => {
        const remember = rememberFromCookie(readCookies().find((c) => c.name === REMEMBER_COOKIE)?.value);
        toSet.forEach(({ name, value, options }) => writeCookie(name, value, applyRemember(options, remember, value)));
      },
    },
  });
  return cached;
}

/**
 * Browser Supabase client, created lazily.
 *
 * Client components commonly grab this during render (`useMemo(() => createClient(), [])`),
 * and Next runs that same render on the server when it prerenders a page at build
 * time. Constructing the real client there would demand the public env vars during
 * the build and hard-fail if they were absent. So this hands back a proxy and only
 * builds the actual client when a property is first touched — which only ever
 * happens in an event handler or effect, i.e. in the browser.
 */
export function createClient(): BrowserClient {
  return new Proxy({} as BrowserClient, {
    get(_target, prop) {
      const client = realClient() as unknown as Record<string | symbol, unknown>;
      const value = client[prop];
      return typeof value === "function" ? value.bind(client) : value;
    },
    has(_target, prop) {
      return prop in (realClient() as unknown as object);
    },
  });
}
