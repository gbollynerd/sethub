import Link from "next/link";
import type { ReactNode } from "react";
import { LiveSearch, LiveSelect } from "@/components/filters";
import { Pagination } from "@/components/pagination";
import { formatValue } from "@/components/charts/chart-format";
import { Badge } from "@/components/ui";
import { formatDate, titleCase } from "@/lib/format";
import type { SchoolRow, SetRow } from "@/lib/platform-analytics";

type Params = Record<string, string | undefined>;
type Col<R> = { key: string; label: string; cell: (r: R) => ReactNode; sort?: boolean };
const n = (v: number) => formatValue(Number(v));

export const SET_SORTS = ["members", "name", "joined_30d", "active_7d", "actions_30d", "collected", "created_at"];
export const SCHOOL_SORTS = ["members", "name", "sets", "active_7d", "details"];

/** A table on wide screens and cards on phones, sorted and paged on the server. */
function DataTable<R extends { id: string; name: string }>({ title, note, rows, cols, head, sp, page, per, total, sort, desc, noun, search, controls = true, footer }: {
  title: string; note?: string; rows: R[]; cols: Array<Col<R>>; head: (r: R) => ReactNode; sp: Params; page: number; per: number; total: number;
  sort: string; desc: boolean; noun: string; search?: string; controls?: boolean; footer?: ReactNode;
}) {
  const href = (key: string) => {
    const q = new URLSearchParams(Object.entries(sp).filter((e): e is [string, string] => Boolean(e[1])));
    q.set("sort", key);
    q.set("dir", sort === key ? (desc ? "asc" : "desc") : key === "name" ? "asc" : "desc");
    q.delete("page");
    return `/platform?${q}`;
  };
  const th = (key: string, label: string, right: boolean, sortable = true) => (
    <th key={key} scope="col" aria-sort={controls && sort === key ? (desc ? "descending" : "ascending") : undefined} className={`px-3 py-2.5 font-semibold [overflow-wrap:normal] first:pl-5 last:pr-5 ${right ? "text-right" : ""}`}>
      {controls && sortable ? (
        <Link href={href(key)} scroll={false} className={`inline-flex min-h-6 items-center gap-1 hover:underline ${sort === key ? "text-[var(--color-ink)]" : ""}`}>
          {label}<span aria-hidden="true" className={sort === key ? "" : "opacity-40"}>{sort === key ? (desc ? "↓" : "↑") : "↕"}</span>
        </Link>
      ) : label}
    </th>
  );
  return (
    <section className="card-flat mt-4 min-w-0" aria-label={title}>
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 sm:px-5">
        <div><h3 className="font-display text-[0.98rem] font-semibold">{title}</h3>{note ? <p className="text-xs text-[var(--color-muted)]">{note}</p> : null}</div>
        {controls ? (
          <div className="flex w-full flex-wrap gap-2 sm:w-auto">
            <LiveSearch size="sm" placeholder={search} className="min-w-0 flex-1 sm:w-64 sm:flex-none" />
            {/* Phones have no column headings to tap. */}
            <LiveSelect name="sort" label="Sort by" allLabel="Most members" className="w-auto md:hidden" options={[{ key: "name", label: "Name" }, ...cols.filter((c) => c.sort !== false && c.key !== "members")].map((c) => ({ value: c.key, label: c.label }))} />
          </div>
        ) : footer}
      </div>
      {rows.length === 0 ? <p className="border-t border-[var(--color-line)] px-5 py-8 text-center text-sm text-[var(--color-muted)]">{sp.q ? `No ${noun} match “${sp.q}”.` : `No ${noun} yet.`}</p> : (
        <>
          <div className="hidden overflow-x-auto md:block" role="region" aria-label={`${title}, table`} tabIndex={0}>
            <table className="w-full text-left text-sm">
              <thead className="border-y border-[var(--color-line)] bg-[var(--color-surface-2)] text-xs text-[var(--color-muted)]">
                <tr>{th("name", titleCase(noun.replace(/s$/, "")), false)}{cols.map((c) => th(c.key, c.label, true, c.sort !== false))}</tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-b border-[var(--color-line)] last:border-0 hover:bg-[var(--color-surface-2)]">
                    <th scope="row" className="min-w-[13rem] px-3 py-3 pl-5 text-left font-normal">{head(r)}</th>
                    {cols.map((c) => <td key={c.key} className="whitespace-nowrap px-3 py-3 text-right tabular last:pr-5">{c.cell(r)}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="divide-y divide-[var(--color-line)] border-t border-[var(--color-line)] md:hidden">
            {rows.map((r) => (
              <li key={r.id} className="px-4 py-4 text-sm">
                {head(r)}
                <dl className="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-1.5">
                  {cols.map((c) => <div key={c.key} className="flex items-baseline justify-between gap-2"><dt className="text-xs text-[var(--color-muted)]">{c.label}</dt><dd className="font-semibold tabular">{c.cell(r)}</dd></div>)}
                </dl>
              </li>
            ))}
          </ul>
        </>
      )}
      {controls ? <div className="px-4 pb-4 sm:px-5"><Pagination path="/platform" searchParams={sp} page={page} per={per} total={total} noun={noun} className="!mt-4" /></div> : null}
    </section>
  );
}

type Common = { sp: Params; page: number; per: number; sort: string; desc: boolean; canOpen: boolean };

export function SetsTable({ rows, compact, footer, ...p }: Common & { rows: SetRow[]; compact?: boolean; footer?: ReactNode }) {
  const cols: Array<Col<SetRow>> = [
    { key: "members", label: "Members", cell: (r) => n(r.members) },
    { key: "active_7d", label: "Active, 7 days", cell: (r) => n(r.active_7d) },
    { key: "joined_30d", label: "Joined, 30 days", cell: (r) => n(r.joined_30d) },
    { key: "actions_30d", label: "Things done, 30 days", cell: (r) => n(r.actions_30d) },
    { key: "collected", label: "Collected", cell: (r) => formatValue(Number(r.collected), `money:${r.currency}`) },
    ...(compact ? [] : [{ key: "created_at", label: "Created", cell: (r: SetRow) => formatDate(r.created_at) }]),
  ];
  return (
    <DataTable title={compact ? "Biggest sets" : "Every set"} note={compact ? undefined : "These columns don't change with the period above"} noun="sets" search="Search set or school" rows={rows} cols={cols} total={Number(rows[0]?.total ?? 0)} controls={!compact} footer={footer} {...p}
      head={(r) => (
        <div className="min-w-0">
          {p.canOpen ? <Link href={`/s/${r.id}`} prefetch={false} className="font-semibold hover:underline">{r.name}</Link> : <span className="font-semibold">{r.name}</span>}
          {r.status === "verified" ? <span className="ml-2"><Badge tone="positive">Verified</Badge></span> : null}
          <p className="text-xs text-[var(--color-muted)]">{r.school}{r.pending ? ` · ${n(r.pending)} waiting to join` : ""}</p>
        </div>
      )} />
  );
}

export function SchoolsTable({ rows, ...p }: Common & { rows: SchoolRow[] }) {
  return (
    <DataTable title="Every school" note="Details counts crest, motto, year founded, website and town" noun="schools" search="Search school, town or state" rows={rows} total={Number(rows[0]?.total ?? 0)} {...p}
      cols={[
        { key: "members", label: "Members", cell: (r) => n(r.members) },
        { key: "sets", label: "Sets", cell: (r) => n(r.sets) },
        { key: "active_7d", label: "Active, 7 days", cell: (r) => n(r.active_7d) },
        { key: "details", label: "Details", cell: (r) => `${r.details} of 5` },
      ]}
      head={(r) => (
        <div className="min-w-0">
          <span className="font-semibold">{r.name}</span>{!r.is_active ? <span className="ml-2"><Badge>Hidden</Badge></span> : null}
          <p className="text-xs text-[var(--color-muted)]">{[titleCase(r.type), r.place].filter(Boolean).join(" · ")}</p>
        </div>
      )} />
  );
}
