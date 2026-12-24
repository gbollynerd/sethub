import Link from "next/link";
import { withParams } from "@/lib/paging";

/**
 * Previous / numbered pages / next, plus "Showing 1–24 of 230".
 * Server component: every control is a plain link, so it works without JS
 * and keeps the rest of the query string (filters, sort, view).
 */
export function Pagination({
  path,
  searchParams,
  page,
  per,
  total,
  noun = "results",
  className = "",
}: {
  path: string;
  searchParams: Record<string, string | string[] | undefined>;
  page: number;
  per: number;
  total: number;
  noun?: string;
  className?: string;
}) {
  const pages = Math.max(1, Math.ceil(total / per));
  if (total === 0) return null;
  const start = (page - 1) * per + 1;
  const end = Math.min(total, page * per);
  const href = (p: number) => withParams(path, searchParams, { page: p === 1 ? null : p });

  return (
    <nav aria-label="Pagination" className={`mt-6 flex flex-col items-center justify-between gap-3 sm:flex-row ${className}`}>
      <p className="text-sm text-[var(--color-muted)]" aria-live="polite">
        Showing <span className="tabular font-semibold text-[var(--color-ink)]">{start.toLocaleString()}–{end.toLocaleString()}</span> of{" "}
        <span className="tabular font-semibold text-[var(--color-ink)]">{total.toLocaleString()}</span> {noun}
      </p>
      {pages > 1 ? (
        <div className="flex items-center gap-1">
          <PageLink href={page > 1 ? href(page - 1) : null} label="Previous" rel="prev">
            ← <span className="hidden sm:inline">Previous</span>
          </PageLink>
          {pageList(page, pages).map((p, i) =>
            p === "…" ? (
              <span key={`gap-${i}`} className="px-1.5 text-sm text-[var(--color-subtle)]" aria-hidden="true">…</span>
            ) : (
              <Link
                key={p}
                href={href(p)}
                aria-label={`Page ${p}`}
                aria-current={p === page ? "page" : undefined}
               
                className={`grid h-9 min-w-9 place-items-center rounded-full px-2 text-sm tabular transition ${
                  p === page
                    ? "bg-[var(--color-inverse)] font-semibold text-[var(--color-on-inverse)]"
                    : "text-[var(--color-muted)] hover:bg-[var(--color-canvas-2)] hover:text-[var(--color-ink)]"
                } ${Math.abs(p - page) > 1 && p !== 1 && p !== pages ? "hidden sm:grid" : ""}`}
              >
                {p}
              </Link>
            ),
          )}
          <PageLink href={page < pages ? href(page + 1) : null} label="Next" rel="next">
            <span className="hidden sm:inline">Next</span> →
          </PageLink>
        </div>
      ) : null}
    </nav>
  );
}

function PageLink({ href, label, rel, children }: { href: string | null; label: string; rel: string; children: React.ReactNode }) {
  const cls = "btn btn-ghost btn-sm";
  return href ? (
    <Link href={href} rel={rel} aria-label={label} className={cls}>{children}</Link>
  ) : (
    <span aria-disabled="true" aria-label={label} className={`${cls} pointer-events-none opacity-40`}>{children}</span>
  );
}

/** 1 … 4 5 6 … 20 */
function pageList(page: number, pages: number): Array<number | "…"> {
  const set = new Set([1, pages, page - 1, page, page + 1].filter((p) => p >= 1 && p <= pages));
  const sorted = [...set].sort((a, b) => a - b);
  const out: Array<number | "…"> = [];
  sorted.forEach((p, i) => {
    if (i > 0 && p - sorted[i - 1] > 1) out.push("…");
    out.push(p);
  });
  return out;
}
