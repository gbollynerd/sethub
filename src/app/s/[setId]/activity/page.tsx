import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getWorkspace } from "@/lib/workspace";
import { EmptyState, PageHeader } from "@/components/ui";
import { ActivityItem, type ActivityRow } from "@/components/activity/activity-list";

export const metadata = { title: "Recent activity" };
export const dynamic = "force-dynamic";

const PER_PAGE = 30;

/** Filters, by what people would look for. Each matches activity verbs. */
const FILTERS: Array<{ key: string; label: string; verbs: string[] }> = [
  { key: "all", label: "Everything", verbs: [] },
  { key: "people", label: "People", verbs: ["joined the set", "took office as", "is celebrating a birthday today"] },
  { key: "events", label: "Events", verbs: ["created an event"] },
  { key: "community", label: "Community", verbs: ["posted an announcement", "started a poll", "opened a quiz"] },
  { key: "elections", label: "Elections", verbs: ["opened nominations for", "opened voting in", "published the results of"] },
  { key: "resources", label: "Resources", verbs: ["created an album", "shared a document", "shared a link"] },
];

const TZ = "Africa/Lagos";
function dayLabel(iso: string) {
  const key = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
  const d = new Date(iso);
  const today = key(new Date());
  const yesterday = key(new Date(Date.now() - 86_400_000));
  if (key(d) === today) return "Today";
  if (key(d) === yesterday) return "Yesterday";
  return new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: TZ }).format(d);
}

export default async function ActivityPage({
  params,
  searchParams,
}: {
  params: Promise<{ setId: string }>;
  searchParams: Promise<{ show?: string; page?: string }>;
}) {
  const { setId } = await params;
  const sp = await searchParams;
  const ws = await getWorkspace(setId);
  const supabase = await createClient();
  const filter = FILTERS.find((f) => f.key === sp.show) ?? FILTERS[0];
  const page = Math.max(1, Number(sp.page) || 1);

  let query = supabase
    .from("activity_feed")
    .select("id, verb, object_label, href, icon, created_at, actor_id", { count: "exact" })
    .eq("set_id", setId)
    .order("created_at", { ascending: false })
    .range((page - 1) * PER_PAGE, page * PER_PAGE - 1);
  if (filter.verbs.length) query = query.in("verb", filter.verbs);
  const { data: raw, count } = await query;

  const actorIds = [...new Set((raw ?? []).map((r) => r.actor_id as string).filter(Boolean))];
  const { data: people } = actorIds.length
    ? await supabase.from("profiles").select("id, display_name, avatar_url").in("id", actorIds)
    : { data: [] };
  const byId = new Map((people ?? []).map((p) => [p.id as string, p]));
  const rows: ActivityRow[] = (raw ?? []).map((r) => {
    const p = byId.get(r.actor_id as string);
    return { ...(r as unknown as ActivityRow), actor: (p?.display_name as string) ?? null, avatar_url: (p?.avatar_url as string) ?? null };
  });

  // Group by day.
  const groups: Array<{ day: string; items: ActivityRow[] }> = [];
  for (const r of rows) {
    const day = dayLabel(r.created_at);
    const g = groups[groups.length - 1];
    if (g && g.day === day) g.items.push(r);
    else groups.push({ day, items: [r] });
  }

  const total = count ?? 0;
  const pages = Math.max(1, Math.ceil(total / PER_PAGE));
  const href = (patch: { show?: string; page?: number }) => {
    const show = patch.show ?? filter.key;
    const p = patch.page ?? 1;
    const q = new URLSearchParams();
    if (show !== "all") q.set("show", show);
    if (p > 1) q.set("page", String(p));
    const s = q.toString();
    return `/s/${setId}/activity${s ? `?${s}` : ""}`;
  };

  return (
    <div className="mx-auto max-w-3xl">
      <Link href={`/s/${setId}`} className="btn btn-quiet btn-sm mb-3">← Dashboard</Link>
      <PageHeader
        eyebrow={ws.set.name}
        title="Recent activity"
        description="Who joined, what's on, and what's new across the set."
      />

      <nav aria-label="Filter activity" className="no-scrollbar -mx-4 mb-5 flex gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
        {FILTERS.map((f) => (
          <Link
            key={f.key}
            href={href({ show: f.key })}
            scroll={false}
            aria-current={f.key === filter.key ? "page" : undefined}
            className={`chip shrink-0 whitespace-nowrap transition ${f.key === filter.key ? "chip-brand" : "hover:border-[var(--color-ink)]"}`}
          >
            {f.label}
          </Link>
        ))}
      </nav>

      {groups.length === 0 ? (
        <EmptyState
          icon="sparkle"
          title={filter.key === "all" ? "Nothing yet" : `No ${filter.label.toLowerCase()} activity yet`}
          description="When people join, post or start something, it shows up here."
        />
      ) : (
        <div className="space-y-6">
          {groups.map((g) => (
            <section key={g.day} aria-label={g.day}>
              <h2 className="mb-2.5 text-xs font-semibold uppercase tracking-[0.1em] text-[var(--color-subtle)]">{g.day}</h2>
              <ul className="card space-y-4 p-4 sm:p-5">
                {g.items.map((a) => <ActivityItem key={String(a.id)} a={a} setId={setId} />)}
              </ul>
            </section>
          ))}
        </div>
      )}

      {pages > 1 ? (
        <nav aria-label="Pages" className="mt-6 flex items-center justify-between gap-3">
          {page > 1 ? <Link href={href({ page: page - 1 })} className="btn btn-quiet btn-sm">← Newer</Link> : <span />}
          <p className="text-sm text-[var(--color-muted)]">Page {page} of {pages}</p>
          {page < pages ? <Link href={href({ page: page + 1 })} className="btn btn-quiet btn-sm">Older →</Link> : <span />}
        </nav>
      ) : null}
    </div>
  );
}
