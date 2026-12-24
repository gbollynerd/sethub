export function money(value: number | string | null | undefined, currency = "NGN") {
  const n = Number(value ?? 0);
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency,
    maximumFractionDigits: n % 1 === 0 ? 0 : 2,
  }).format(n);
}

export function compactMoney(value: number | string | null | undefined, currency = "NGN") {
  const n = Number(value ?? 0);
  if (Math.abs(n) < 1_000_000) return money(n, currency);
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency,
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(n);
}

export function num(value: number | string | null | undefined) {
  return new Intl.NumberFormat("en-NG").format(Number(value ?? 0));
}

export function pct(value: number | string | null | undefined, digits = 0) {
  return `${Number(value ?? 0).toFixed(digits)}%`;
}

const DATE_TZ = "Africa/Lagos";

export function formatDate(input: string | Date | null | undefined, opts?: Intl.DateTimeFormatOptions) {
  if (!input) return "—";
  const d = typeof input === "string" ? new Date(input) : input;
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: DATE_TZ,
    ...opts,
  }).format(d);
}

/** Day-of-month and short month for date tiles, in the app's time zone. */
export function dateParts(input: string | Date) {
  const d = typeof input === "string" ? new Date(input) : input;
  const parts = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: DATE_TZ }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return { day: get("day"), month: get("month"), year: get("year") };
}

export function formatDateTime(input: string | Date | null | undefined) {
  return formatDate(input, { hour: "2-digit", minute: "2-digit", hour12: true });
}

export function formatTime(input: string | Date | null | undefined) {
  if (!input) return "—";
  const d = typeof input === "string" ? new Date(input) : input;
  return new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: DATE_TZ,
  }).format(d);
}

export function relativeTime(input: string | Date | null | undefined) {
  if (!input) return "";
  const d = typeof input === "string" ? new Date(input) : input;
  const diff = d.getTime() - Date.now();
  const abs = Math.abs(diff);
  const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

  const units: Array<[Intl.RelativeTimeFormatUnit, number]> = [
    ["year", 31_536_000_000],
    ["month", 2_592_000_000],
    ["week", 604_800_000],
    ["day", 86_400_000],
    ["hour", 3_600_000],
    ["minute", 60_000],
  ];
  for (const [unit, ms] of units) {
    if (abs >= ms) return rtf.format(Math.round(diff / ms), unit);
  }
  return "just now";
}

export function countdown(input: string | Date | null | undefined) {
  if (!input) return "";
  const d = typeof input === "string" ? new Date(input) : input;
  const ms = d.getTime() - Date.now();
  if (ms <= 0) return "closed";
  const days = Math.floor(ms / 86_400_000);
  const hours = Math.floor((ms % 86_400_000) / 3_600_000);
  if (days > 0) return `${days}d ${hours}h left`;
  const mins = Math.floor((ms % 3_600_000) / 60_000);
  return `${hours}h ${mins}m left`;
}

export function initials(name: string | null | undefined, fallback = "?") {
  if (!name) return fallback;
  const parts = name.trim().split(/\s+/).slice(0, 2);
  return parts.map((p) => p[0]?.toUpperCase() ?? "").join("") || fallback;
}

/**
 * Stable colour from any string, for avatar initials and department chips. Each one
 * passes 4.5:1 as text on its own 12% tint, and under white text.
 */
export function tintFor(seed: string) {
  const palette = [
    "#05646A", "#5A5875", "#0A684D", "#874B11",
    "#145C9C", "#8A3F77", "#8D4720", "#316458",
  ];
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return palette[h % palette.length];
}

/**
 * A colour someone picked (department, group, role, calendar layer), darkened
 * just enough to carry white text at 4.5:1. Works on both themes. Colours that
 * aren't hex, and missing ones, become the brand fill.
 */
export function whiteTextFill(color: string | null | undefined) {
  if (!color || !/^#[0-9a-f]{6}$/i.test(color)) return "var(--color-brand-fill)";
  let rgb = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  const luminance = () => {
    const [r, g, b] = rgb.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  while (1.05 / (luminance() + 0.05) < 4.5) rgb = rgb.map((v) => Math.floor(v * 0.95));
  return `#${rgb.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

export function titleCase(value: string | null | undefined) {
  if (!value) return "";
  return value
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function toCsv(rows: Record<string, unknown>[]): string {
  if (!rows.length) return "";
  const headers = Object.keys(rows[0]);
  const escape = (v: unknown) => {
    if (v === null || v === undefined) return "";
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [
    headers.map(titleCase).join(","),
    ...rows.map((r) => headers.map((h) => escape(r[h])).join(",")),
  ].join("\n");
}

/**
 * Time-of-day greeting. Pass the viewer's time zone; with none (in the
 * browser) it uses the device's own clock. On the server there's no viewer
 * clock, so callers should render <Greeting> on the client instead.
 */
export function greeting(now = new Date(), timeZone?: string) {
  let hour: number;
  try {
    hour = Number(
      new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: timeZone ?? (typeof window === "undefined" ? DATE_TZ : undefined) }).format(now),
    );
  } catch {
    hour = now.getHours();
  }
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

/** "1 member", "2 members". Pass the plural when it isn't just word + "s". */
export function plural(n: number | null | undefined, word: string, many = `${word}s`) {
  const count = n ?? 0;
  return `${count.toLocaleString("en")} ${count === 1 ? word : many}`;
}
