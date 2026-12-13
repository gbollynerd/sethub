import Link from "next/link";
import { ensureSaved } from "@/lib/form-errors";
import { redirect } from "next/navigation";
import { Pagination } from "@/components/pagination";
import { readPaging, withParams } from "@/lib/paging";
import { readDateRange, groupByDay } from "@/lib/date-range";
import { DateFilter, DayDivider } from "@/components/feed/feed-parts";
import { createClient } from "@/lib/supabase/server";
import { getWorkspace } from "@/lib/workspace";
import { PageHeader, EmptyState } from "@/components/ui";
import { NotificationRow, type NotificationItem } from "@/components/notifications/notification-row";

export const metadata = { title: "Notifications" };
export const dynamic = "force-dynamic";

// Notifications are global to the account, not scoped to the set you're
// currently viewing — same cross-app behaviour as the bell in the topbar.
export default async function NotificationsPage({
  params,
  searchParams,
}: {
  params: Promise<{ setId: string }>;
  searchParams: Promise<{ page?: string; filter?: string; when?: string; from?: string; to?: string }>;
}) {
  const { setId } = await params;
  const sp = await searchParams;
  const { filter } = sp;
  const ws = await getWorkspace(setId);
  const supabase = await createClient();
  const pg = readPaging(sp, { allowed: [30], defaultPer: 30 });

  const unreadOnly = filter === "unread";
  const range = readDateRange(sp);
  const path = `/s/${setId}/notifications`;

  let query = supabase
    .from("notifications")
    .select("id, kind, title, body, href, read_at, created_at, priority, icon", { count: "exact" })
    .is("archived_at", null)
    .order("created_at", { ascending: false })
    .range(pg.from, pg.to);
  if (unreadOnly) query = query.is("read_at", null);
  if (range.since) query = query.gte("created_at", range.since);
  if (range.until) query = query.lt("created_at", range.until);

  const { data: notifications, count: notificationsTotal } = await query;

  async function markAllRead() {
    "use server";
    const supabase = await createClient();
    const workspace = await getWorkspace(setId);
    if (!workspace.userId) return;
    ensureSaved(await supabase.from("notifications").update({ read_at: new Date().toISOString() }).is("read_at", null), `/s/${setId}/notifications`);
    redirect(withParams(`/s/${setId}/notifications`, sp as Record<string, string | undefined>, { page: null }));
  }

  return (
    <div className="mx-auto max-w-[76rem]">
      <PageHeader
        eyebrow={ws.set.name}
        title="Notifications"
        description="Everything relevant across every community you belong to, in one place."
        action={
          <form action={markAllRead}>
            <button type="submit" className="btn btn-ghost btn-sm">Mark all read</button>
          </form>
        }
      />

      <div className="mb-4 space-y-3">
        <nav aria-label="Show" className="flex gap-1.5">
          <Link
            href={withParams(path, sp, { filter: null, page: null })}
            scroll={false}
            aria-current={!unreadOnly ? "page" : undefined}
            className={`btn btn-sm ${!unreadOnly ? "btn-primary" : "btn-ghost"}`}
          >
            All
          </Link>
          <Link
            href={withParams(path, sp, { filter: "unread", page: null })}
            scroll={false}
            aria-current={unreadOnly ? "page" : undefined}
            className={`btn btn-sm ${unreadOnly ? "btn-primary" : "btn-ghost"}`}
          >
            Unread
          </Link>
        </nav>
        <DateFilter path={path} sp={sp} when={range.when} fromDay={range.fromDay} toDay={range.toDay} today={range.today} />
      </div>

      <div className="card overflow-hidden !p-0">
        {!notifications || notifications.length === 0 ? (
          <EmptyState
            icon="bell"
            title={range.when !== "any" ? "Nothing in these dates" : unreadOnly ? "You're all caught up" : "Nothing here yet"}
            description={
              range.when !== "any"
                ? "Try a wider date range."
                : unreadOnly
                  ? "No unread notifications."
                  : "Notifications about events, elections, polls, quizzes, projects and more will show up here."
            }
          />
        ) : (
          <ul>
            {groupByDay(notifications as NotificationItem[]).map((g) => (
              <li key={g.day}>
                <ul>
                  <DayDivider day={g.day} />
                  {g.items.map((n) => <NotificationRow key={n.id} notification={n} />)}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </div>
      <Pagination path={`/s/${setId}/notifications`} searchParams={sp as Record<string, string | undefined>} page={pg.page} per={pg.per} total={notificationsTotal ?? 0} noun="notifications" />
    </div>
  );
}
