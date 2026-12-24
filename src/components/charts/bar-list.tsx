"use client";

import { useId, useState } from "react";
import { TONES, formatValue, type ValueFormat } from "@/components/charts/chart-format";

export type BarRow = { label: string; value: number; note?: string };

/**
 * Compares amounts across named things. The rows are plain text with a bar
 * under each, so there is nothing hidden behind a hover. Long lists get pages.
 */
export function BarList({ title, note, rows, format = "count", max, per = 8, tone = 1, empty = "Nothing here yet." }: {
  title: string; note?: string; rows: BarRow[]; format?: ValueFormat;
  /** What a full bar means. Percentages use 100; otherwise it's the largest row. */
  max?: number; per?: number; tone?: 1 | 2 | 3; empty?: string;
}) {
  const [page, setPage] = useState(0);
  const id = useId();
  const full = max ?? (format === "percent" ? 100 : Math.max(1, ...rows.map((r) => r.value)));
  const pages = Math.ceil(rows.length / per);
  const shown = rows.slice(page * per, page * per + per);
  return (
    <section className="card-flat flex min-w-0 flex-col p-4 sm:p-5" aria-labelledby={id}>
      <h3 id={id} className="font-display text-[0.98rem] font-semibold">{title}</h3>
      {note ? <p className="text-xs text-[var(--color-muted)]">{note}</p> : null}
      {rows.length ? (
        <ul className="mt-3 space-y-3" aria-live={pages > 1 ? "polite" : undefined}>
          {shown.map((r) => (
            <li key={r.label}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="min-w-0 break-words">{r.label}{r.note ? <span className="text-xs text-[var(--color-muted)]"> · {r.note}</span> : null}</span>
                <span className="shrink-0 font-semibold tabular">{formatValue(r.value, format)}</span>
              </div>
              <div aria-hidden="true" className="mt-1 h-2 overflow-hidden rounded-r-[4px] bg-[var(--color-surface-2)]">
                <div className="h-full rounded-r-[4px]" style={{ width: `${r.value > 0 ? Math.max(1, Math.min(100, (r.value / full) * 100)) : 0}%`, background: TONES[tone] }} />
              </div>
            </li>
          ))}
        </ul>
      ) : <p className="mt-3 text-sm text-[var(--color-muted)]">{empty}</p>}
      {pages > 1 ? (
        <nav aria-label={`${title}, pages`} className="mt-auto flex items-center justify-between gap-2 pt-4 text-xs text-[var(--color-muted)]">
          <button type="button" className="btn btn-ghost btn-sm" disabled={page === 0} onClick={() => setPage(page - 1)} aria-label={`${title}: previous page`}>←</button>
          <span>{page * per + 1}–{Math.min(rows.length, (page + 1) * per)} of {rows.length}</span>
          <button type="button" className="btn btn-ghost btn-sm" disabled={page >= pages - 1} onClick={() => setPage(page + 1)} aria-label={`${title}: next page`}>→</button>
        </nav>
      ) : null}
    </section>
  );
}
