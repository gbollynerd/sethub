/** Small, dependency-free validators shared by forms and server actions. */

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function isEmail(v: string) {
  return v.length <= 254 && EMAIL_RE.test(v);
}

/** Letters (any script), spaces, apostrophes, hyphens and dots — 1 to 60 chars. */
export function isPersonName(v: string) {
  return /^[\p{L}\p{M}][\p{L}\p{M}' .-]{0,59}$/u.test(v);
}

/** Loose international phone: optional +, 7–15 digits, common separators. */
export function normalisePhone(v: string): string | null {
  const trimmed = v.trim();
  if (!trimmed) return "";
  if (!/^\+?[\d\s().-]{7,22}$/.test(trimmed)) return null;
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length < 7 || digits.length > 15) return null;
  return (trimmed.startsWith("+") ? "+" : "") + digits;
}

/** http(s) links only — blocks javascript:, data: and friends. */
export function safeHttpUrl(v: string | null | undefined): string | null {
  if (!v) return null;
  const raw = v.trim();
  if (!raw) return null;
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    if (!u.hostname.includes(".")) return null;
    return u.toString();
  } catch {
    return null;
  }
}

/** For rendering stored links: returns a safe href or undefined. */
export function safeHref(v: string | null | undefined): string | undefined {
  return safeHttpUrl(v) ?? undefined;
}

export function passwordProblem(pw: string): string | null {
  if (pw.length < 8) return "Use a password of at least 8 characters.";
  if (pw.length > 72) return "Use a password of 72 characters or fewer.";
  if (!/[a-z]/i.test(pw) || !/\d/.test(pw)) return "Mix letters and at least one number.";
  return null;
}
