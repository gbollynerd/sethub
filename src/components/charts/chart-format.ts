/** One colour per series, for each theme (globals.css). */
export const TONES = { 1: "var(--color-chart-1)", 2: "var(--color-chart-2)", 3: "var(--color-chart-3)" } as const;

/** How a chart writes its values. A string, so server components can pass it to client charts. */
export type ValueFormat = "count" | "percent" | "bytes" | `money:${string}`;

export function formatValue(v: number, f: ValueFormat = "count", compact = false): string {
  if (f === "percent") return `${Math.round(v)}%`;
  if (f === "bytes") {
    const u = ["B", "KB", "MB", "GB", "TB"];
    let i = 0;
    while (v >= 1000 && i < u.length - 1) { v /= 1000; i++; }
    return `${v >= 100 || i === 0 ? Math.round(v) : v.toFixed(1)} ${u[i]}`;
  }
  const opts: Intl.NumberFormatOptions = compact && Math.abs(v) >= 10000 ? { notation: "compact", maximumFractionDigits: 1 } : { maximumFractionDigits: 0 };
  if (f.startsWith("money:")) {
    try {
      return new Intl.NumberFormat("en-NG", { ...opts, style: "currency", currency: f.slice(6), currencyDisplay: "narrowSymbol" }).format(v);
    } catch { /* an unknown currency code */ }
  }
  return new Intl.NumberFormat("en-GB", opts).format(v);
}

/** Round axis steps: 1, 2, 2.5 or 5 times a power of ten; whole numbers only. */
export function niceTicks(max: number, count = 4): number[] {
  if (max <= 0) return [0, 1];
  const raw = max / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = Math.max(1, [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw && Number.isInteger(s)) ?? Math.ceil(raw));
  const ticks = [];
  for (let t = 0; t < max + step; t += step) ticks.push(t);
  return ticks;
}
