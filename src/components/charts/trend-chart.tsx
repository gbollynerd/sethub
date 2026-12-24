"use client";

import { useEffect, useId, useRef, useState } from "react";
import { TONES, formatValue, niceTicks, type ValueFormat } from "@/components/charts/chart-format";

export type Series = { name: string; values: number[]; tone?: 1 | 2 | 3 };

/**
 * Change over time, as lines or bars, with one scale. Hover, touch or the arrow
 * keys read out each point; "Show as a table" holds every value.
 */
export function TrendChart({ title, note, summary, points, series, kind = "line", format = "count", height = 220, unit }: {
  title: string; note?: string; summary?: React.ReactNode;
  /** Short label for the axis and full label for the read-out. */
  points: Array<{ short: string; full: string }>;
  series: Series[]; kind?: "line" | "bar"; format?: ValueFormat; height?: number; unit: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  const [at, setAt] = useState<number | null>(null);
  const id = useId();

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const n = points.length;
  const all = series.flatMap((s) => s.values);
  const empty = !all.some((v) => v > 0);
  const ticks = niceTicks(Math.max(...all, 0));
  const top = ticks[ticks.length - 1];
  const labels = ticks.map((t) => formatValue(t, format, true));
  const left = Math.max(28, Math.max(...labels.map((l) => l.length)) * 7 + 10);
  const right = kind === "line" ? 10 : 2, upper = 10, lower = 26;
  const iw = Math.max(0, w - left - right), ih = height - upper - lower;
  const slot = kind === "bar" ? iw / n : iw / Math.max(1, n - 1);
  const x = (i: number) => left + (kind === "bar" ? slot * (i + 0.5) : n === 1 ? iw / 2 : slot * i);
  const y = (v: number) => upper + ih - (v / top) * ih;
  const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(iw / 64))));
  // Count back from the latest, so the newest label always shows.
  const showLabel = (i: number) => (n - 1 - i) % every === 0;
  const barW = Math.min(24, Math.max(2, slot - 2));

  const pick = (clientX: number) => {
    const r = box.current!.getBoundingClientRect();
    const px = clientX - r.left - left;
    setAt(Math.min(n - 1, Math.max(0, kind === "bar" ? Math.floor(px / slot) : Math.round(px / (slot || 1)))));
  };
  const onKey = (e: React.KeyboardEvent) => {
    const go: Record<string, number> = { ArrowLeft: (at ?? n) - 1, ArrowRight: (at ?? -1) + 1, Home: 0, End: n - 1 };
    if (e.key === "Escape") return setAt(null);
    if (!(e.key in go)) return;
    e.preventDefault();
    setAt(Math.min(n - 1, Math.max(0, go[e.key])));
  };
  const read = (i: number) => `${points[i].full}: ${series.map((s) => `${series.length > 1 ? `${s.name} ` : ""}${formatValue(s.values[i], format)}`).join(", ")}`;

  return (
    <figure className="card-flat flex min-w-0 flex-col p-4 sm:p-5" aria-labelledby={`${id}-t`}>
      <figcaption className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
        <div className="min-w-0">
          <h3 id={`${id}-t`} className="font-display text-[0.98rem] font-semibold">{title}</h3>
          {note ? <p className="text-xs text-[var(--color-muted)]">{note}</p> : null}
        </div>
        {summary ? <div className="text-sm text-[var(--color-muted)]">{summary}</div> : null}
      </figcaption>
      {series.length > 1 ? (
        <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--color-ink-2)]">
          {series.map((s, k) => (
            <li key={s.name} className="flex items-center gap-1.5">
              <span aria-hidden="true" className={kind === "line" ? "h-0.5 w-4 rounded" : "h-2.5 w-2.5 rounded-[3px]"} style={{ background: TONES[s.tone ?? ((k + 1) as 1 | 2 | 3)] }} />{s.name}
            </li>
          ))}
        </ul>
      ) : null}

      <div
        ref={box}
        role="group"
        tabIndex={empty ? undefined : 0}
        aria-label={empty ? `${title}: nothing yet` : `${title} chart, ${n} ${unit}s. Use the left and right arrow keys to read each ${unit}.`}
        className="relative mt-3 rounded-[var(--radius-sm)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-brand)] focus-visible:ring-offset-4"
        style={{ height, touchAction: "pan-y" }}
        onKeyDown={empty ? undefined : onKey}
        onBlur={() => setAt(null)}
        onPointerMove={empty ? undefined : (e) => pick(e.clientX)}
        onPointerDown={empty ? undefined : (e) => pick(e.clientX)}
        onPointerLeave={() => setAt(null)}
      >
        {empty ? (
          <p className="grid h-full place-items-center rounded-[var(--radius-sm)] bg-[var(--color-surface-2)] px-4 text-center text-sm text-[var(--color-muted)]">Nothing in this period yet.</p>
        ) : w > 0 ? (
          <svg width={w} height={height} aria-hidden="true" className="block">
            {ticks.map((t, i) => (
              <g key={t}>
                <line x1={left} x2={w - right} y1={y(t)} y2={y(t)} stroke="var(--color-line)" strokeWidth={1} />
                <text x={left - 8} y={y(t)} dy="0.32em" textAnchor="end" fontSize={11} fill="var(--color-muted)" className="tabular">{labels[i]}</text>
              </g>
            ))}
            {points.map((p, i) => showLabel(i) ? (
              <text key={i} x={i === n - 1 && slot < 44 ? w - right : x(i)} y={height - 6} fontSize={11} fill="var(--color-muted)" textAnchor={i === n - 1 && (kind === "line" || slot < 44) ? "end" : kind === "line" && i === 0 ? "start" : "middle"}>{p.short}</text>
            ) : null)}
            {kind === "bar" ? series[0].values.map((v, i) => {
              const h = Math.max(v > 0 ? 2 : 0, upper + ih - y(v)), r = Math.min(4, h, barW / 2), bx = x(i) - barW / 2, by = upper + ih - h;
              return h ? <path key={i} d={`M${bx},${by + h}V${by + r}Q${bx},${by} ${bx + r},${by}H${bx + barW - r}Q${bx + barW},${by} ${bx + barW},${by + r}V${by + h}Z`} fill={TONES[series[0].tone ?? 1]} opacity={at === null || at === i ? 1 : 0.45} /> : null;
            }) : (
              <>
                {at !== null ? <line x1={x(at)} x2={x(at)} y1={upper} y2={upper + ih} stroke="var(--color-line-input)" strokeWidth={1} /> : null}
                {series.map((s, k) => {
                  const c = TONES[s.tone ?? ((k + 1) as 1 | 2 | 3)];
                  const d = s.values.map((v, i) => `${i ? "L" : "M"}${x(i)},${y(v)}`).join("");
                  const dot = at ?? n - 1;
                  return (
                    <g key={s.name}>
                      {series.length === 1 ? <path d={`${d}L${x(n - 1)},${upper + ih}L${x(0)},${upper + ih}Z`} fill={c} opacity={0.1} /> : null}
                      <path d={d} fill="none" stroke={c} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
                      <circle cx={x(dot)} cy={y(s.values[dot])} r={4.5} fill={c} stroke="var(--color-surface)" strokeWidth={2} />
                    </g>
                  );
                })}
              </>
            )}
          </svg>
        ) : null}
        {at !== null && w > 0 ? (
          <div aria-hidden="true" className="pointer-events-none absolute top-0 z-10 w-max max-w-[14rem] rounded-[var(--radius-sm)] bg-[var(--color-tooltip)] px-3 py-2 text-xs text-white shadow-[var(--shadow-lift)]"
            style={{ left: Math.min(Math.max(x(at), 80), w - 80), transform: "translateX(-50%)" }}>
            <p className="text-white/80">{points[at].full}</p>
            {series.map((s, k) => (
              <p key={s.name} className="mt-0.5 flex items-center gap-1.5">
                {series.length > 1 ? <span className="h-0.5 w-3 rounded" style={{ background: s.tone === 2 || (!s.tone && k === 1) ? "#b3a8f5" : "#5fd0d6" }} /> : null}
                <strong className="text-sm font-semibold">{formatValue(s.values[at], format)}</strong> <span className="text-white/80">{s.name}</span>
              </p>
            ))}
          </div>
        ) : null}
      </div>
      <p className="sr-only" aria-live="polite">{at !== null ? read(at) : ""}</p>

      {!empty ? (
        <details className="mt-2 text-sm">
          <summary className="inline-flex min-h-8 cursor-pointer items-center text-xs font-semibold text-[var(--color-brand-dark)]">Show as a table</summary>
          <div className="mt-1 max-h-72 overflow-auto rounded-[var(--radius-sm)] border border-[var(--color-line)]" tabIndex={0} role="region" aria-label={`${title}, table`}>
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 bg-[var(--color-surface-2)] text-xs text-[var(--color-muted)]">
                <tr><th scope="col" className="px-3 py-2 font-semibold capitalize">{unit}</th>{series.map((s) => <th key={s.name} scope="col" className="px-3 py-2 text-right font-semibold">{s.name}</th>)}</tr>
              </thead>
              <tbody>
                {points.map((p, i) => ({ p, i })).reverse().map(({ p, i }) => (
                  <tr key={i} className="border-t border-[var(--color-line)]"><th scope="row" className="px-3 py-1.5 font-normal">{p.full}</th>{series.map((s) => <td key={s.name} className="px-3 py-1.5 text-right tabular">{formatValue(s.values[i], format)}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      ) : null}
    </figure>
  );
}
