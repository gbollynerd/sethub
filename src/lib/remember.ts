/**
 * "Keep me signed in on this device".
 *
 * @supabase/ssr always writes its auth cookies with a 400-day Max-Age. When a
 * person unticks the box we strip Max-Age/Expires as the cookies are written,
 * which turns them into session cookies the browser drops when it closes.
 *
 * The choice itself lives in a small first-party cookie. It is strictly
 * necessary (it carries out an explicit request), so it needs no consent.
 */
export const REMEMBER_COOKIE = "sethub_remember";
export const REMEMBER_MAX_AGE = 400 * 24 * 60 * 60;

type Opts = { maxAge?: number; expires?: Date | number | string; [k: string]: unknown } | undefined;

/** `remember` false → auth cookies become browser-session cookies. Removals (maxAge 0) pass through. */
export function applyRemember<T extends Opts>(options: T, remember: boolean, value: string): T {
  if (remember || !options || value === "") return options;
  if (typeof options.maxAge === "number" && options.maxAge <= 0) return options;
  const { maxAge: _m, expires: _e, ...rest } = options;
  void _m;
  void _e;
  return rest as T;
}

export function rememberFromCookie(value: string | undefined | null) {
  return value !== "0";
}
