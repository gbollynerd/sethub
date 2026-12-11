/**
 * Every date and time in SetHub is entered and shown in Lagos time (WAT,
 * UTC+1, no daylight saving), matching src/lib/format.ts. A browser
 * <input type="datetime-local"> has no timezone, so parse and fill it here
 * instead of with `new Date(value)`, which would use the server's or the
 * viewer's own timezone and shift the time.
 */
export const APP_TZ_LABEL = "Lagos time (WAT)";
const OFFSET = "+01:00";
const OFFSET_MS = 60 * 60 * 1000;

/** "2026-12-28T18:00" (Lagos) → ISO string in UTC, or null. */
export function wallTimeToIso(value: FormDataEntryValue | string | null | undefined): string | null {
  if (!value || typeof value !== "string") return null;
  const v = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(v)) return null;
  const d = new Date(`${v.slice(0, 16)}:00${OFFSET}`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** ISO string → "YYYY-MM-DDTHH:mm" in Lagos time, for a datetime-local input. */
export function isoToWallTime(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Date(d.getTime() + OFFSET_MS).toISOString().slice(0, 16);
}
