"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { IconGrid, IconList } from "@/components/icons";
import { Spinner } from "@/components/forms";

/** View toggle, sort and page-size controls for the People directory. */
export function PeopleToolbar({
  view,
  sort,
  dir,
  per,
  sortOptions,
  perOptions,
}: {
  view: "grid" | "list";
  sort: string;
  dir: "asc" | "desc";
  per: number;
  sortOptions: Array<{ value: string; label: string }>;
  perOptions: readonly number[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();

  const hrefWith = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(changes)) {
      if (v === null || v === "") next.delete(k);
      else next.set(k, v);
    }
    const qs = next.toString();
    return qs ? `${pathname}?${qs}` : pathname;
  };
  const go = (changes: Record<string, string | null>) =>
    start(() => router.replace(hrefWith({ ...changes, page: null }), { scroll: false }));

  const selectCls = "field w-auto py-1.5 pl-3 pr-8 text-sm";

  return (
    // Phones: one full-width row (Sort by · choice · direction). Wider screens: compact, on the right.
    <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
      <div role="group" aria-label="Layout" className="hidden rounded-full sm:inline-flex border border-[var(--color-line)] bg-[var(--color-surface)] p-0.5">
        {([["grid", "Grid", IconGrid], ["list", "List", IconList]] as const).map(([v, label, Icon]) => (
          <Link
            key={v}
            href={hrefWith({ view: v })}
            scroll={false}
            onClick={() => {
              // Remember the choice on this device for next time.
              document.cookie = `sh_people_view=${v}; path=/; max-age=31536000; samesite=lax`;
            }}
            aria-current={view === v ? "true" : undefined}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium transition ${
              view === v ? "bg-[var(--color-inverse)] text-[var(--color-on-inverse)]" : "text-[var(--color-muted)] hover:text-[var(--color-ink)]"
            }`}
          >
            <Icon size={16} /> {label}
          </Link>
        ))}
      </div>

      <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:flex-none">
        <label htmlFor="people-sort" className="shrink-0 text-sm text-[var(--color-muted)]">Sort by</label>
        <select id="people-sort" className={`${selectCls} min-w-0 flex-1 sm:flex-none`} value={sort} onChange={(e) => go({ sort: e.target.value })}>
          {sortOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        <button
          type="button"
          className="btn btn-ghost btn-sm shrink-0"
          onClick={() => go({ dir: dir === "asc" ? "desc" : null })}
          aria-label={dir === "asc" ? "Ascending. Switch to descending" : "Descending. Switch to ascending"}
          title={dir === "asc" ? "Ascending" : "Descending"}
        >
          {dir === "asc" ? "↑ A–Z" : "↓ Z–A"}
        </button>
      </div>

      <div className="hidden items-center gap-1.5 sm:flex">
        <label htmlFor="people-per" className="hidden text-sm text-[var(--color-muted)] sm:inline">Show</label>
        <select id="people-per" className={selectCls} value={per} onChange={(e) => go({ per: e.target.value })}>
          {perOptions.map((n) => <option key={n} value={n}>{n} per page</option>)}
        </select>
      </div>
      {pending ? <Spinner size={15} /> : null}
    </div>
  );
}
