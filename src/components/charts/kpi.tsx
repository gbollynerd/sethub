import Link from "next/link";
import type { ReactNode } from "react";
import { TONES } from "@/components/charts/chart-format";

/** One headline number, with how it moved and a small line of its recent shape. */
export function Kpi({ label, value, note, change, trend, href }: {
  label: string; value: string; note?: ReactNode;
  /** Same measure for this period and the one before it. */
  change?: { now: number; before: number; text: string };
  trend?: number[]; href?: string;
}) {
  const diff = change ? change.now - change.before : 0;
  const body = (
    <>
      <p className="text-sm font-medium text-[var(--color-muted)]">{label}</p>
      <div className="mt-1 flex items-end justify-between gap-3">
        <p className="font-display text-[1.75rem] font-semibold leading-tight tracking-tight">{value}</p>
        {trend && trend.some((v) => v > 0) ? <Spark values={trend} /> : null}
      </div>
      {note ? <p className="mt-1.5 text-xs text-[var(--color-muted)]">{note}</p> : null}
      {change ? (
        <p className="mt-1 text-xs text-[var(--color-muted)]">
          <span className={`font-semibold ${diff > 0 ? "text-[var(--color-positive-ink)]" : diff < 0 ? "text-[var(--color-critical-ink)]" : "text-[var(--color-ink-2)]"}`}>
            <span aria-hidden="true">{diff > 0 ? "▲" : diff < 0 ? "▼" : "="}</span> {diff === 0 ? "No change" : `${new Intl.NumberFormat("en-GB", { maximumFractionDigits: 0 }).format(Math.abs(diff))} ${diff > 0 ? "more" : "fewer"}`}
          </span> {change.text}
        </p>
      ) : null}
    </>
  );
  const cls = "card-flat block min-w-0 p-4 sm:p-5";
  return href ? <Link href={href} className={`${cls} transition hover:border-[var(--color-line-input)]`}>{body}</Link> : <div className={cls}>{body}</div>;
}

function Spark({ values }: { values: number[] }) {
  const max = Math.max(...values, 1), min = Math.min(...values), span = max - min || 1, n = values.length;
  const pts = values.map((v, i) => `${(i / Math.max(1, n - 1)) * 68 + 2},${26 - ((v - min) / span) * 22}`);
  return (
    <svg width={72} height={30} viewBox="0 0 72 30" aria-hidden="true" className="mb-1 max-sm:hidden shrink-0">
      <polyline points={pts.join(" ")} fill="none" stroke={TONES[1]} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}
