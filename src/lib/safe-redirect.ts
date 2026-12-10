/**
 * Only ever redirect to a path on this site. Rejects absolute URLs,
 * protocol-relative "//evil.com", backslash tricks ("/\\evil.com"), userinfo
 * ("@evil.com" appended to an origin) and control characters.
 */
export function safeNext(value: string | null | undefined, fallback = "/app"): string {
  if (!value) return fallback;
  const v = value.trim();
  if (!v.startsWith("/") || v.startsWith("//") || v.startsWith("/\\")) return fallback;
  if (/[\u0000-\u001f\\@]/.test(v)) return fallback;
  if (v.length > 512) return fallback;
  return v;
}

/** Invite tokens are hex/base62; anything else is dropped. */
export function safeInviteToken(value: string | null | undefined): string {
  const v = (value ?? "").trim();
  return /^[A-Za-z0-9_-]{6,128}$/.test(v) ? v : "";
}
