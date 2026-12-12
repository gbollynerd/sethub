"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { IconClose, IconSearch } from "@/components/icons";
import { Spinner } from "@/components/forms";

const PRESETS: Array<{ key: string; label: string; days: number | null }> = [
  { key: "today", label: "Today", days: 0 },
  { key: "7d", label: "Last 7 days", days: 7 },
  { key: "30d", label: "Last 30 days", days: 30 },
  { key: "90d", label: "Last 3 months", days: 90 },
];

function isoDay(d: Date) {
  return d.toISOString().slice(0, 10);
}

/** Search as you type, plus a date range with quick presets. Updates the URL. */
export function AuditFilters() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();
  const [q, setQ] = useState(params.get("q") ?? "");
  const first = useRef(true);

  const push = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(changes)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    next.delete("page");
    start(() => router.replace(`${pathname}${next.toString() ? `?${next}` : ""}`, { scroll: false }));
  };

  // Debounced search: results update a moment after typing stops.
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const t = setTimeout(() => push({ q: q.trim() || null }), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const from = params.get("from") ?? "";
  const to = params.get("to") ?? "";
  const applyPreset = (days: number) => {
    const end = new Date();
    const startDay = new Date();
    startDay.setDate(end.getDate() - days);
    push({ from: isoDay(startDay), to: isoDay(end) });
  };
  const activePreset = PRESETS.find((p) => {
    if (p.days === null || !from || !to) return false;
    const s = new Date(); s.setDate(s.getDate() - p.days);
    return from === isoDay(s) && to === isoDay(new Date());
  })?.key;

  return (
    <div className="card mb-4 space-y-3 p-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
        <label className="relative flex-1">
          <span className="field-label">Search</span>
          <IconSearch size={15} className="pointer-events-none absolute bottom-3.5 left-3 text-[var(--color-subtle)]" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="A name, an amount, a title or an action"
            className="field pl-9"
            aria-describedby="audit-search-hint"
          />
          <span id="audit-search-hint" className="sr-only">Results update as you type</span>
        </label>
        <div className="grid grid-cols-2 gap-3 sm:flex sm:items-end">
          <label>
            <span className="field-label">From</span>
            <input type="date" value={from} max={to || undefined} onChange={(e) => push({ from: e.target.value || null })} className="field" />
          </label>
          <label>
            <span className="field-label">To</span>
            <input type="date" value={to} min={from || undefined} onChange={(e) => push({ to: e.target.value || null })} className="field" />
          </label>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {PRESETS.map((p) => (
          <button
            key={p.key}
            type="button"
            onClick={() => applyPreset(p.days!)}
            aria-pressed={activePreset === p.key}
            className={`chip transition ${activePreset === p.key ? "chip-brand" : "hover:border-[var(--color-ink)]"}`}
          >
            {p.label}
          </button>
        ))}
        {from || to || q ? (
          <button type="button" onClick={() => { setQ(""); push({ q: null, from: null, to: null }); }} className="btn btn-quiet btn-sm">
            <IconClose size={13} /> Clear filters
          </button>
        ) : null}
        {pending ? <span className="ml-auto inline-flex items-center gap-1.5 text-xs text-[var(--color-subtle)]"><Spinner /> Updating…</span> : null}
      </div>
    </div>
  );
}
