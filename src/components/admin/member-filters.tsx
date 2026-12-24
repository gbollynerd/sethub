"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { IconClose, IconFilter, IconPlus } from "@/components/icons";
import { Spinner } from "@/components/forms";
import {
  DAY_CHOICES, describeFilter, encodeFilters, opsFor,
  type FilterColumn, type FilterOp, type MemberFilter,
} from "@/lib/member-filters";

function useFilterWriter() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();
  const write = (filters: MemberFilter[]) => {
    const next = new URLSearchParams(params.toString());
    const enc = encodeFilters(filters);
    if (enc) next.set("f", enc);
    else next.delete("f");
    next.delete("page");
    const qs = next.toString();
    start(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  };
  return { write, pending };
}

/** "Filter" button that opens a small builder: pick a column, a condition and a value. */
export function MemberFilterButton({ columns, filters }: { columns: FilterColumn[]; filters: MemberFilter[] }) {
  const { write, pending } = useFilterWriter();
  const [open, setOpen] = useState(false);
  const [col, setCol] = useState(columns[0]?.key ?? "");
  const column = columns.find((c) => c.key === col) ?? columns[0];
  const ops = column ? opsFor(column) : [];
  const [op, setOp] = useState<FilterOp>(ops[0]?.op ?? "contains");
  const [value, setValue] = useState("");
  const ref = useRef<HTMLDivElement>(null);

  // A new column resets the condition and value to sensible defaults.
  useEffect(() => {
    if (!column) return;
    const first = opsFor(column)[0];
    setOp(first.op);
    setValue(column.kind === "date" ? "30" : column.kind === "choice" ? column.choices?.[0] ?? "" : "");
  }, [col]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  const needsValue = ops.find((o) => o.op === op)?.needsValue ?? false;
  const ready = !!column && (!needsValue || value.trim() !== "");

  const add = () => {
    if (!ready || !column) return;
    write([...filters, { col: column.key, op, value: needsValue ? value.trim() : "" }]);
    setOpen(false);
    if (column.kind === "text") setValue("");
  };

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="dialog"
        className={`btn btn-sm whitespace-nowrap ${filters.length ? "btn-soft" : "btn-quiet"}`}
      >
        {pending ? <Spinner /> : <IconFilter size={15} />} Filter
        {filters.length ? <span className="tabular rounded-full bg-[var(--color-brand-fill)] px-1.5 text-[0.7rem] leading-5 text-white">{filters.length}</span> : null}
      </button>
      {open && column ? (
        <div
          role="dialog"
          aria-label="Add a filter"
          className="absolute right-0 z-30 mt-2 w-[min(20rem,calc(100vw-2.5rem))] space-y-3 rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-surface)] p-3 shadow-[var(--shadow-pop,var(--shadow-card))]"
        >
          <label className="block">
            <span className="field-label">Column</span>
            <select className="field" value={column.key} onChange={(e) => setCol(e.target.value)}>
              {columns.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="field-label">Condition</span>
            <select className="field" value={op} onChange={(e) => setOp(e.target.value as FilterOp)}>
              {ops.map((o) => <option key={o.op} value={o.op}>{o.label}</option>)}
            </select>
          </label>
          {needsValue ? (
            <label className="block">
              <span className="field-label">{column.kind === "date" ? "Period" : "Value"}</span>
              {column.kind === "date" ? (
                <select className="field" value={value} onChange={(e) => setValue(e.target.value)}>
                  {DAY_CHOICES.map((d) => <option key={d.value} value={d.value}>{op === "older" ? `${d.label} ago` : d.label}</option>)}
                </select>
              ) : column.kind === "choice" ? (
                <select className="field" value={value} onChange={(e) => setValue(e.target.value)}>
                  {(column.choices ?? []).map((v) => <option key={v} value={v}>{v}</option>)}
                </select>
              ) : (
                <input
                  className="field"
                  value={value}
                  autoFocus
                  onChange={(e) => setValue(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }}
                  placeholder={`Type part of the ${column.label.toLowerCase()}`}
                />
              )}
            </label>
          ) : null}
          <button type="button" onClick={add} disabled={!ready} className="btn btn-primary btn-sm w-full">
            <IconPlus size={14} /> Add filter
          </button>
        </div>
      ) : null}
    </div>
  );
}

/** The filters in use, each removable, plus Clear all. */
export function ActiveMemberFilters({ columns, filters }: { columns: FilterColumn[]; filters: MemberFilter[] }) {
  const { write, pending } = useFilterWriter();
  if (!filters.length) return null;
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2" aria-label="Filters in use">
      {filters.map((f, i) => (
        <span key={`${f.col}-${i}`} className="chip chip-brand">
          <span className="min-w-0 truncate">{describeFilter(f, columns)}</span>
          <button
            type="button"
            onClick={() => write(filters.filter((_, j) => j !== i))}
            aria-label={`Remove filter: ${describeFilter(f, columns)}`}
            className="-mr-1.5 grid h-6 w-6 shrink-0 place-items-center rounded-full hover:bg-[var(--color-hover)]"
          >
            <IconClose size={11} />
          </button>
        </span>
      ))}
      <button type="button" onClick={() => write([])} className="text-sm font-medium text-[var(--color-ink)] underline underline-offset-4">
        Clear all
      </button>
      {pending ? <Spinner /> : null}
    </div>
  );
}
