import { redirect } from "next/navigation";
import Link from "next/link";
import { Pagination } from "@/components/pagination";
import { readPaging } from "@/lib/paging";
import { createClient } from "@/lib/supabase/server";
import { can, canAny, FINANCE_ADMIN_PERMS, getWorkspace } from "@/lib/workspace";
import { PageHeader, StatTile } from "@/components/ui";
import { DuesList } from "@/components/lists";
import { SendAllDuesRemindersButton } from "@/components/finance/send-all-dues-reminders-button";
import { IconPlus } from "@/components/icons";
import { first } from "@/lib/rows";
import { money, pct } from "@/lib/format";

export const metadata = { title: "Dues & levies" };
export const dynamic = "force-dynamic";

export default async function DuesPage({ params, searchParams }: { params: Promise<{ setId: string }>; searchParams: Promise<{ page?: string }> }) {
  const { setId } = await params;
  const sp = await searchParams;
  const ws = await getWorkspace(setId);
  // Members follow their own dues on Dues & payments; this page is for finance officers.
  if (!canAny(ws, FINANCE_ADMIN_PERMS)) redirect(`/s/${setId}/finances/my-dues`);
  const supabase = await createClient();
  const pg = readPaging(sp, { allowed: [25], defaultPer: 25 });

  const { data: dues, count: duesTotal } = await supabase
    .from("dues")
    .select("id, title, period_label, amount, currency, due_date, frequency, assigned_count, paid_count, expected_total, collected_total, department_id, set_departments ( name )", { count: "exact" })
    .eq("set_id", setId)
    .order("due_date", { ascending: false })
    .range(pg.from, pg.to);

  const items = (dues ?? []).map((d) => ({
    ...d,
    department: first(d.set_departments) as { name: string } | null,
  }));

  // Totals cover every due, not just the page on screen.
  const { data: sums } = await supabase.from("dues").select("expected_total, collected_total").eq("set_id", setId).limit(20000);
  const expected = (sums ?? []).reduce((s, d) => s + Number(d.expected_total), 0);
  const collected = (sums ?? []).reduce((s, d) => s + Number(d.collected_total), 0);

  const canRemind = canAny(ws, ["finance.dues_remind", "finance.dues_manage"]);
  const { count: owingCount } = canRemind
    ? await supabase.from("set_dues_outstanding").select("membership_id", { count: "exact", head: true }).eq("set_id", setId).gt("outstanding", 0)
    : { count: 0 };

  return (
    <div className="mx-auto max-w-[76rem]">
      <PageHeader
        eyebrow={`Manage set · Finances · ${ws.set.name}`}
        title="Dues & levies"
        description="Dues and levies for this set, with the collection rate for each."
        action={
          canRemind || can(ws, "finance.dues_manage") ? (
            <div className="flex flex-wrap items-start gap-2">
              {canRemind && (owingCount ?? 0) > 0 ? <SendAllDuesRemindersButton setId={setId} owingCount={owingCount ?? undefined} /> : null}
              {can(ws, "finance.dues_manage") ? (
                <Link href={`/s/${setId}/finances/dues/new`} className="btn btn-primary btn-sm">
                  <IconPlus size={15} /> Create dues
                </Link>
              ) : null}
            </div>
          ) : undefined
        }
      />

      <div className="stat-grid mb-6 grid grid-cols-2 gap-3 sm:gap-4 sm:grid-cols-3">
        <StatTile label="Expected" value={money(expected, ws.set.currency)} icon="chart" tone="brand" />
        <StatTile label="Collected" value={money(collected, ws.set.currency)} icon="check" tone="positive" />
        <StatTile
          label="Collection rate"
          value={pct(expected > 0 ? (collected / expected) * 100 : 0)}
          icon="finance"
          tone={collected / Math.max(expected, 1) >= 0.8 ? "positive" : "caution"}
        />
      </div>

      <DuesList setId={setId} items={items} manage={can(ws, "finance.dues_manage")} />
      <Pagination path={`/s/${setId}/finances/dues`} searchParams={sp as Record<string, string | undefined>} page={pg.page} per={pg.per} total={duesTotal ?? 0} noun="dues" />
    </div>
  );
}
