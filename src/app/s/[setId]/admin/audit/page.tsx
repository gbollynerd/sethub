import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Pagination } from "@/components/pagination";
import { readPaging } from "@/lib/paging";
import { createClient } from "@/lib/supabase/server";
import { can, getWorkspace } from "@/lib/workspace";
import { EmptyState, PageHeader } from "@/components/ui";
import { Icon } from "@/components/icons";
import { formatDate, formatTime } from "@/lib/format";
import { AUDIT_CATEGORIES, auditCategory, auditPhrase } from "@/lib/audit";
import { AuditFilters } from "@/components/admin/audit-filters";

export const metadata = { title: "Audit log" };
export const dynamic = "force-dynamic";

type SP = { page?: string; q?: string; cat?: string; from?: string; to?: string };

const DAY = /^\d{4}-\d{2}-\d{2}$/;

export default async function AuditPage({
  params,
  searchParams,
}: {
  params: Promise<{ setId: string }>;
  searchParams: Promise<SP>;
}) {
  const { setId } = await params;
  const sp = await searchParams;
  const ws = await getWorkspace(setId);
  if (!can(ws, "audit.view")) redirect(`/s/${setId}`);

  const supabase = await createClient();
  const pg = readPaging(sp, { allowed: [50], defaultPer: 50 });
  const q = (sp.q ?? "").trim().slice(0, 80);
  const cat = AUDIT_CATEGORIES.some((c) => c.key === sp.cat) ? sp.cat! : null;
  const fromIso = sp.from && DAY.test(sp.from) ? `${sp.from}T00:00:00Z` : null;
  // "To" includes the whole day.
  const toIso = sp.to && DAY.test(sp.to) ? new Date(Date.parse(`${sp.to}T00:00:00Z`) + 864e5).toISOString() : null;

  let query = supabase
    .from("audit_log")
    .select("id, action, entity_type, entity_label, summary, actor_name, created_at", { count: "exact" })
    .eq("set_id", setId)
    .order("created_at", { ascending: false })
    .range(pg.from, pg.to);
  if (cat) query = query.like("action", `${cat}.%`);
  if (fromIso) query = query.gte("created_at", fromIso);
  if (toIso) query = query.lt("created_at", toIso);
  if (q) {
    const safe = q.replace(/[%,()*]/g, " ");
    query = query.or(`action.ilike.%${safe}%,entity_label.ilike.%${safe}%,summary.ilike.%${safe}%,actor_name.ilike.%${safe}%`);
  }

  const [{ data: entries, count: entriesTotal }, { data: counts }] = await Promise.all([
    query,
    supabase.rpc("audit_category_counts", { p_set: setId, p_q: q || null, p_from: fromIso, p_to: toIso }),
  ]);

  const countOf = new Map(((counts ?? []) as Array<{ category: string; total: number }>).map((c) => [c.category, Number(c.total)]));
  const allCount = [...countOf.values()].reduce((a, b) => a + b, 0);
  const chips = AUDIT_CATEGORIES.filter((c) => countOf.get(c.key) || c.key === cat);

  const base = `/s/${setId}/admin/audit`;
  const hrefFor = (nextCat: string | null) => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    if (sp.from) p.set("from", sp.from);
    if (sp.to) p.set("to", sp.to);
    if (nextCat) p.set("cat", nextCat);
    return p.toString() ? `${base}?${p}` : base;
  };

  // Group the page by day.
  const days: Array<{ day: string; items: NonNullable<typeof entries> }> = [];
  for (const e of entries ?? []) {
    const day = formatDate(e.created_at as string);
    const last = days[days.length - 1];
    if (last && last.day === day) last.items.push(e);
    else days.push({ day, items: [e] });
  }

  return (
    <div className="mx-auto max-w-[76rem]">
      <PageHeader
        title="Audit log"
        description="Every administrative action in the set: who did it, to what, and when. Members can’t see this page."
      />

      <Suspense fallback={null}>
        <AuditFilters />
      </Suspense>

      <nav aria-label="Audit categories" className="no-scrollbar -mx-4 mb-5 flex gap-1.5 overflow-x-auto px-4 pb-0.5 sm:mx-0 sm:flex-wrap sm:gap-2 sm:overflow-visible sm:px-0">
        <Link href={hrefFor(null)} aria-current={!cat ? "page" : undefined} className={`chip shrink-0 whitespace-nowrap transition ${!cat ? "chip-brand" : "hover:border-[var(--color-ink)]"}`}>
          All ({allCount})
        </Link>
        {chips.map((c) => (
          <Link
            key={c.key}
            href={hrefFor(c.key)}
            aria-current={cat === c.key ? "page" : undefined}
            className={`chip shrink-0 whitespace-nowrap transition ${cat === c.key ? "chip-brand" : "hover:border-[var(--color-ink)]"}`}
          >
            {c.label} ({countOf.get(c.key) ?? 0})
          </Link>
        ))}
      </nav>

      {!entries?.length ? (
        <EmptyState
          icon="document"
          title={q || cat || sp.from || sp.to ? "Nothing matches these filters" : "Nothing logged yet"}
          description={q || cat || sp.from || sp.to ? "Try a wider date range, another category or different words." : "Administrative actions are recorded here as they happen."}
        />
      ) : (
        <div className="space-y-6">
          {days.map((d) => (
            <section key={d.day}>
              <h2 className="mb-2 text-sm font-semibold text-[var(--color-ink-2)]">{d.day}</h2>
              <ul className="card divide-y divide-[var(--color-line)] p-0">
                {d.items.map((e) => {
                  const c = auditCategory(e.action as string);
                  return (
                    <li key={e.id as number} className="flex gap-3 px-4 py-3 sm:gap-4">
                      <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-[var(--radius-sm)] bg-[var(--color-canvas-2)] text-[var(--color-ink-2)]" title={c.label}>
                        <Icon name={c.icon} size={16} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm leading-snug">
                          <span className="font-semibold">{(e.actor_name as string | null) ?? "SetHub (automatic)"}</span>{" "}
                          {auditPhrase(e.action as string)}
                          {e.entity_label ? <>: <span className="font-medium">{e.entity_label as string}</span></> : null}
                        </p>
                        {e.summary ? <p className="mt-0.5 text-sm text-[var(--color-muted)]">{e.summary as string}</p> : null}
                        <p className="mt-1 text-xs text-[var(--color-subtle)]">
                          {c.label} · <span className="font-mono">{e.action as string}</span>
                        </p>
                      </div>
                      <time dateTime={e.created_at as string} className="shrink-0 pt-0.5 text-xs text-[var(--color-subtle)] tabular">
                        {formatTime(e.created_at as string)}
                      </time>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
      <Pagination path={base} searchParams={sp as Record<string, string | undefined>} page={pg.page} per={pg.per} total={entriesTotal ?? 0} noun="entries" />
    </div>
  );
}
