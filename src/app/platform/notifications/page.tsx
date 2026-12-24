import Link from "next/link";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requirePlatform } from "@/lib/platform";
import { holds, type PlatformPerm } from "@/lib/platform-perms";
import { getUser } from "@/lib/workspace";
import { readPaging, withParams } from "@/lib/paging";
import { groupByDay } from "@/lib/date-range";
import { PlatformShell } from "@/components/platform/platform-shell";
import { DayDivider } from "@/components/feed/feed-parts";
import { NotificationRow, type NotificationItem } from "@/components/notifications/notification-row";
import { DeviceNotifications } from "@/components/pwa/device-notifications";
import { Pagination } from "@/components/pagination";
import { SubmitButton } from "@/components/forms";
import { EmptyState } from "@/components/ui";

export const metadata = { title: "Notifications · SetHub admin" };
export const dynamic = "force-dynamic";

const HEARS: Array<[PlatformPerm, string]> = [
  ["sets.verify", "Verification requests, reports and ownership claims, and new sets"],
  ["schools.manage", "School suggestions"],
  ["sets.delete", "Requests to delete a set"],
];

export default async function PlatformNotificationsPage({ searchParams }: { searchParams: Promise<{ filter?: string; page?: string }> }) {
  const access = await requirePlatform();
  const sp = await searchParams;
  const unreadOnly = sp.filter === "unread";
  const pg = readPaging(sp, { allowed: [20], defaultPer: 20 });
  const supabase = await createClient();
  let query = supabase.from("notifications").select("id, kind, title, body, href, read_at, created_at, priority, icon", { count: "exact" })
    .is("archived_at", null).order("created_at", { ascending: false }).range(pg.from, pg.to);
  if (unreadOnly) query = query.is("read_at", null);
  const [{ data, count }, { count: unread }] = await Promise.all([
    query, supabase.from("notifications").select("id", { count: "exact", head: true }).is("archived_at", null).is("read_at", null),
  ]);
  const path = "/platform/notifications";
  const hears = HEARS.filter(([p]) => holds(access, p)).map(([, t]) => t);

  async function markAllRead() {
    "use server";
    const me = await getUser();
    if (!me) return;
    await (await createClient()).from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", me.id).is("read_at", null);
    revalidatePath("/platform/notifications");
  }

  return (
    <PlatformShell access={access} active="notifications" title="Notifications"
      intro={unread ? `${unread} unread.` : "You're all caught up."}
      action={unread ? <form action={markAllRead}><SubmitButton className="btn btn-ghost btn-sm" pendingLabel="Marking…">Mark all read</SubmitButton></form> : null}>
      <div className="mt-6 grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="min-w-0">
          <nav aria-label="Show" className="mb-3 flex gap-1.5">
            {([["All", null], ["Unread", "unread"]] as const).map(([label, value]) => {
              const on = unreadOnly === (value === "unread");
              return <Link key={label} href={withParams(path, sp, { filter: value, page: null })} scroll={false} aria-current={on ? "page" : undefined} className={`btn btn-sm ${on ? "btn-primary" : "btn-ghost"}`}>{label}</Link>;
            })}
          </nav>
          <div className="card overflow-hidden !p-0">
            {data?.length ? (
              <ul>
                {groupByDay(data as NotificationItem[]).map((g) => (
                  <li key={g.day}><ul><DayDivider day={g.day} />{g.items.map((n) => <NotificationRow key={n.id} notification={n} />)}</ul></li>
                ))}
              </ul>
            ) : <EmptyState icon="bell" title={unreadOnly ? "You're all caught up" : "Nothing here yet"} description="New requests will show up here as they come in." />}
          </div>
          <Pagination path={path} searchParams={sp} page={pg.page} per={pg.per} total={count ?? 0} noun="notifications" />
        </div>
        <aside aria-label="How you hear about things" className="space-y-4">
          <section className="card-flat p-5">
            <h2 className="font-display text-[0.98rem] font-semibold">What you hear about</h2>
            {hears.length ? <ul className="mt-2 list-disc space-y-1.5 pl-4 text-sm text-[var(--color-muted)]">{hears.map((h) => <li key={h}>{h}</li>)}</ul>
              : <p className="mt-2 text-sm text-[var(--color-muted)]">Your admin access doesn&apos;t include handling requests.</p>}
            <p className="mt-3 text-xs text-[var(--color-muted)]">Each admin hears only about what they can act on.</p>
          </section>
          <DeviceNotifications note="On. This device tells you about new requests even when SetHub is closed, as long as you stay signed in to this account on it." offNote="Off. Turn them on to hear about new requests when SetHub is closed." />
        </aside>
      </div>
    </PlatformShell>
  );
}
