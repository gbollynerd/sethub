import { requirePlatform } from "@/lib/platform";
import { createClient } from "@/lib/supabase/server";
import { PullToRefresh } from "@/components/shell/pull-to-refresh";
import { DeviceCheck } from "@/components/platform/device-check";
import { PlatformView, type PlatformData, type PlatformParams } from "@/components/platform/platform-view";

export const metadata = { title: "Sets & requests · SetHub admin" };
export const dynamic = "force-dynamic";

/**
 * For accounts in platform_admins only (everyone else gets a 404, and the
 * database refuses their writes regardless). Built to stay workable when every
 * queue is long: tiles show what's waiting and for how long, each queue has
 * search, filters and oldest-first sorting, rows expand one at a time, and
 * lists page in twenties.
 */
export default async function PlatformPage({ searchParams }: { searchParams: Promise<PlatformParams> }) {
  const sp = await searchParams;
  const supabase = await createClient();
  const access = await requirePlatform();

  const [{ data: sets }, { data: requests }, { data: reports }, { data: vouchRows }, { data: suggestions }, { data: institutions }, { data: deletions }] = await Promise.all([
    supabase
      .from("sets")
      .select("id, name, status, member_count, created_at, verified_at, owner_id, graduation_year, join_policy, discoverable, institution:institutions ( name ), owner:profiles!sets_owner_id_fkey ( display_name, email )")
      .is("archived_at", null)
      .order("created_at", { ascending: false })
      .limit(2000),
    supabase.from("set_verification_requests").select("id, set_id, role_in_set, evidence, contact_phone, created_at").eq("status", "pending"),
    supabase
      .from("set_reports")
      .select("id, set_id, kind, details, contact, created_at, reporter:profiles!set_reports_reporter_id_fkey ( display_name, email ), sets ( name, institution:institutions ( name ) )")
      .eq("status", "open")
      .order("created_at")
      .limit(500),
    supabase.from("set_vouches").select("set_id"),
    supabase
      .from("school_recommendations")
      .select("id, name, type, city, state, country, website, founded_year, notes, status, created_at, reviewed_at, review_note, submitter:profiles!school_recommendations_submitted_by_fkey ( display_name, email ), institution:institutions ( name )")
      .order("created_at", { ascending: false })
      .limit(500),
    supabase.from("institutions").select("id, name, city, state, type").limit(5000),
    supabase
      .from("set_deletion_requests")
      .select("id, set_id, set_name, institution_name, member_count, reason, status, review_note, created_at, reviewed_at, requested_by")
      .order("created_at", { ascending: false })
      .limit(500),
  ]);

  const pendingRequesterIds = [...new Set((deletions ?? []).slice(0, 200).map((d) => d.requested_by as string).filter(Boolean))];
  const { data: requesterRows } = pendingRequesterIds.length
    ? await supabase.from("profiles").select("id, display_name, email").in("id", pendingRequesterIds)
    : { data: [] };

  const data: PlatformData = {
    sets: sets ?? [], requests: requests ?? [], reports: reports ?? [], vouchRows: vouchRows ?? [],
    suggestions: suggestions ?? [], institutions: institutions ?? [], deletions: deletions ?? [],
    requesterRows: requesterRows ?? [],
  };
  return (
    <>
      <PlatformView sp={sp} data={data} access={access} />
      {/* For fixing phone layout problems: open /platform/sets?device=1 */}
      {(sp as { device?: string }).device ? <DeviceCheck /> : null}
      <PullToRefresh />
    </>
  );
}
