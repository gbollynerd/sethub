import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getWorkspace } from "@/lib/workspace";
import { EmptyState, PageHeader } from "@/components/ui";
import { Pagination } from "@/components/pagination";
import { readPaging, withParams } from "@/lib/paging";
import { readDateRange, groupByDay } from "@/lib/date-range";
import { ActivityRowItem, type ActivityRow } from "@/components/activity/activity-list";
import { DateFilter, DayDivider } from "@/components/feed/feed-parts";

export const metadata = { title: "Recent activity" };
export const dynamic = "force-dynamic";

/** Filters, by what people would look for. Each matches activity verbs. */
const FILTERS: Array<{ key: string; label: string; verbs: string[] }> = [
  { key: "all", label: "Everything", verbs: [] },
  { key: "people", label: "People", verbs: ["joined the set", "took office as", "is celebrating a birthday today"] },
  { key: "events", label: "Events", verbs: ["created an event"] },
  { key: "community", label: "Community", verbs: ["posted an announcement", "started a poll", "opened a quiz"] },
  { key: "elections", label: "Elections", verbs: ["opened nominations for", "opened voting in", "published the results of"] },
  { key: "resources", label: "Resources", verbs: ["created an album", "shared a document", "shared a link"] },
];

type SP = { show?: string; page?: string; when?: string; from?: string; to?: string };

export default async function ActivityPage({ params, searchParams }: { params: Promise<{ setId: string }>; searchParams: Promise<SP> }) {
  const { setId } = await params;
  const sp = await searchParams;
  const ws = await getWorkspace(setId);
  const supabase = await createClient();
  const filter = FILTERS.find((f) => f.key === sp.show) ?? FILTERS[0];
  const pg = readPaging(sp, { allowed: [30], defaultPer: 30 });
  const range = readDateRange(sp);
  const path = `/s/${setId}/activity`;

  let query = supabase
    .from("activity_feed")
    .select("id, verb, object_label, href, icon, created_at, actor_id", { count: "exact" })
    .eq("set_id", setId)
    .order("created_at", { ascending: false })
    .range(pg.from, pg.to);
  if (filter.verbs.length) query = query.in("verb", filter.verbs);
  if (range.since) query = query.gte("created_at", range.since);
  if (range.until) query = query.lt("created_at", range.until);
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
  const groups = groupByDay(rows);
  const filtered = filter.key !== "all" || range.when !== "any";

  return (
    <div className="mx-auto max-w-[76rem]">
      <PageHeader
        eyebrow={ws.set.name}
        title="Recent activity"
        description="Who joined, what's on, and what's new across the set."
        action={<Link href={`/s/${setId}`} className="btn btn-ghost btn-sm">Back to dashboard</Link>}
      />

      <div className="mb-4 space-y-3">
        <nav aria-label="Type" className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
          {FILTERS.map((f) => (
            <Link
              key={f.key}
              href={withParams(path, sp, { show: f.key === "all" ? null : f.key, page: null })}
              scroll={false}
              aria-current={f.key === filter.key ? "page" : undefined}
              className={`btn btn-sm shrink-0 whitespace-nowrap ${f.key === filter.key ? "btn-primary" : "btn-ghost"}`}
            >
              {f.label}
            </Link>
          ))}
        </nav>
        <DateFilter path={path} sp={sp} when={range.when} fromDay={range.fromDay} toDay={range.toDay} today={range.today} />
      </div>

      <div className="card overflow-hidden !p-0">
        {groups.length === 0 ? (
          <EmptyState
            icon="sparkle"
            title={filtered ? "Nothing matches" : "Nothing yet"}
            description={filtered ? "Try another type or a wider date range." : "When people join, post or start something, it shows up here."}
            action={filtered ? <Link href={path} className="btn btn-primary btn-sm">Show everything</Link> : undefined}
          />
        ) : (
          <ul>
            {groups.map((g) => (
              <li key={g.day}>
                <ul>
                  <DayDivider day={g.day} />
                  {g.items.map((a) => <ActivityRowItem key={String(a.id)} a={a} setId={setId} />)}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </div>
      <Pagination path={path} searchParams={sp as Record<string, string | undefined>} page={pg.page} per={pg.per} total={count ?? 0} noun="updates" />
    </div>
  );
}
