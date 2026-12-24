import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requirePlatform } from "@/lib/platform";
import { holds } from "@/lib/platform-perms";
import { RANGES, VIEWS, type Analytics, type SchoolRow, type SetRow } from "@/lib/platform-analytics";
import { PlatformShell } from "@/components/platform/platform-shell";
import { RangePicker, ViewTabs } from "@/components/platform/dashboard/controls";
import { SCHOOL_SORTS, SET_SORTS, SchoolsTable, SetsTable } from "@/components/platform/dashboard/tables";
import { AppSystem, Money, Overview, Schools, Sets, Usage, Users } from "@/components/platform/dashboard/views";

export const metadata = { title: "Dashboard · SetHub admin" };
export const dynamic = "force-dynamic";

const PER = 10;
type Params = { view?: string; range?: string; q?: string; sort?: string; dir?: string; page?: string; show?: string };

/** The first page a SetHub admin sees. Counts and totals only. */
export default async function PlatformDashboard({ searchParams }: { searchParams: Promise<Params> }) {
  const sp = await searchParams;
  const access = await requirePlatform();
  // Notifications sent before the dashboard existed link here with ?show=.
  if (sp.show) redirect(`/platform/sets?${new URLSearchParams(Object.entries(sp).filter((e): e is [string, string] => typeof e[1] === "string"))}`);
  if (!holds(access, "numbers.view")) redirect("/platform/sets");

  const view = VIEWS.find((v) => v.key === sp.view)?.key ?? "overview";
  const range = RANGES.find((r) => r.key === sp.range)?.key ?? "30d";
  const page = Math.max(1, Math.floor(Number(sp.page)) || 1);
  const sort = (view === "schools" ? SCHOOL_SORTS : SET_SORTS).includes(sp.sort ?? "") ? sp.sort! : "members";
  const desc = sp.dir ? sp.dir !== "asc" : sort !== "name";
  const supabase = await createClient();
  const list = { p_q: sp.q ?? "", p_sort: sort, p_desc: desc, p_limit: PER, p_offset: (page - 1) * PER };
  const [{ data, error }, sets, schools] = await Promise.all([
    supabase.rpc("platform_analytics", { p_range: range }),
    view === "sets" ? supabase.rpc("platform_analytics_sets", list) : view === "overview" ? supabase.rpc("platform_analytics_sets", { p_limit: 5 }) : null,
    view === "schools" ? supabase.rpc("platform_analytics_schools", list) : null,
  ]);
  // Past the last page, say after a search: start again at the first.
  if (page > 1 && ((view === "sets" && !sets?.data?.length) || (view === "schools" && !schools?.data?.length))) {
    redirect(`/platform?${new URLSearchParams({ view, range, ...(sp.q ? { q: sp.q } : {}) })}`);
  }
  const d = (error ? null : data) as Analytics | null;
  const url = (v: string, r: string) => `/platform?${new URLSearchParams({ view: v, range: r })}`;
  const canOpen = holds(access, "sets.manage");
  const common = { sp: { ...sp, view, range }, page, per: PER, sort, desc, canOpen };

  return (
    <PlatformShell access={access} active="dashboard" title="Dashboard"
      intro={d ? `Counts and totals across SetHub, up to ${new Date(d.generated_at).toLocaleString("en-GB", { day: "numeric", month: "long", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Africa/Lagos" })} Lagos time.` : undefined}
      action={<RangePicker active={range} ranges={RANGES.map((r) => ({ key: r.key, label: r.label, href: url(view, r.key) }))} />}>
      <div className="mt-5"><ViewTabs active={view} views={VIEWS.map((v) => ({ key: v.key, label: v.label, href: url(v.key, range) }))} /></div>
      <h2 className="sr-only">{VIEWS.find((v) => v.key === view)!.label}</h2>
      {!d ? (
        <p role="alert" className="card-flat mt-4 p-8 text-center text-sm text-[var(--color-muted)]">The numbers couldn&apos;t be loaded. Reload the page to try again.</p>
      ) : (() => {
        const props = { d, range, may: { sets: holds(access, "sets.verify") || holds(access, "sets.delete"), schools: holds(access, "schools.manage"), people: holds(access, "people.view") } };
        if (view === "users") return <Users {...props} />;
        if (view === "sets") return <Sets {...props} table={<SetsTable {...common} rows={(sets?.data ?? []) as SetRow[]} />} />;
        if (view === "schools") return <Schools {...props} table={<SchoolsTable {...common} rows={(schools?.data ?? []) as SchoolRow[]} />} />;
        if (view === "activity") return <Usage {...props} />;
        if (view === "money") return <Money {...props} />;
        if (view === "app") return <AppSystem {...props} />;
        return <Overview {...props} topSets={
          <div className="min-w-0 [&>section]:mt-0"><SetsTable {...common} compact rows={(sets?.data ?? []) as SetRow[]} footer={<Link href={url("sets", range)} className="link text-sm">See every set</Link>} /></div>
        } />;
      })()}
    </PlatformShell>
  );
}
