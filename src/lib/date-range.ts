import { relativeTime } from "@/lib/format";

/**
 * Date filter shared by Recent activity and Notifications, read from the URL:
 *   ?when=today | 7d | 30d | custom (&from=YYYY-MM-DD&to=YYYY-MM-DD)
 * Days are Lagos days, like the rest of SetHub.
 */
export type When = "any" | "today" | "7d" | "30d" | "custom";

const TZ_OFFSET = "+01:00"; // Africa/Lagos (no daylight saving)

function lagosToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date());
}
function addDays(ymd: string, n: number) {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
const validYmd = (s: string | undefined) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : undefined);

export function readDateRange(sp: { when?: string; from?: string; to?: string }) {
  const today = lagosToday();
  const when: When = (["today", "7d", "30d", "custom"] as const).includes(sp.when as never) ? (sp.when as When) : "any";
  let fromDay: string | undefined;
  let toDay: string | undefined;
  if (when === "today") fromDay = today;
  if (when === "7d") fromDay = addDays(today, -6);
  if (when === "30d") fromDay = addDays(today, -29);
  if (when === "custom") {
    fromDay = validYmd(sp.from);
    toDay = validYmd(sp.to);
    if (fromDay && toDay && fromDay > toDay) [fromDay, toDay] = [toDay, fromDay];
  }
  return {
    when,
    fromDay,
    toDay,
    /** Inclusive lower bound, ISO. */
    since: fromDay ? `${fromDay}T00:00:00${TZ_OFFSET}` : null,
    /** Exclusive upper bound, ISO (the day after "to"). */
    until: toDay ? `${addDays(toDay, 1)}T00:00:00${TZ_OFFSET}` : null,
    today,
  };
}

/** "Today", "Yesterday", or "Friday 11 December". */
export function dayLabel(iso: string) {
  const key = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(d);
  const d = new Date(iso);
  const today = key(new Date());
  if (key(d) === today) return "Today";
  if (key(d) === addDays(today, -1)) return "Yesterday";
  const sameYear = key(d).slice(0, 4) === today.slice(0, 4);
  return new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", ...(sameYear ? {} : { year: "numeric" }), timeZone: "Africa/Lagos" }).format(d);
}

/** Group rows by day label, keeping order. */
export function groupByDay<T extends { created_at: string }>(rows: T[]) {
  const groups: Array<{ day: string; items: T[] }> = [];
  for (const r of rows) {
    const day = dayLabel(r.created_at);
    const g = groups[groups.length - 1];
    if (g && g.day === day) g.items.push(r);
    else groups.push({ day, items: [r] });
  }
  return groups;
}

/** Under a day divider: "12 min ago" for today, the clock time for earlier days. */
export function rowTime(iso: string) {
  const sameDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date(iso)) ===
    new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date());
  return sameDay
    ? relativeTime(iso)
    : new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone: "Africa/Lagos" }).format(new Date(iso)).toLowerCase();
}
