import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Logo } from "@/components/brand";
import { SchoolManager, type SchoolRow } from "@/components/platform/school-manager";

export const metadata = { title: "Schools · SetHub admin" };
export const dynamic = "force-dynamic";

/**
 * SetHub admins manage the school directory: add schools, fix names and
 * places, add crests, and hide schools. Schools with sets come first, so new
 * schools that just got their first set are easy to spot.
 */
export default async function PlatformSchoolsPage() {
  const supabase = await createClient();
  const { data: isAdmin } = await supabase.rpc("am_platform_admin");
  if (!isAdmin) notFound();

  const [{ data: institutions }, { data: sets }] = await Promise.all([
    supabase
      .from("institutions")
      .select("id, name, short_name, aka, type, city, state, website, founded_year, logo_url, is_active, created_at")
      .order("name")
      .limit(10000),
    supabase.from("sets").select("institution_id, member_count, created_at").is("archived_at", null).limit(20000),
  ]);

  const stats = new Map<string, { sets: number; members: number; latest: string | null }>();
  for (const s of sets ?? []) {
    const id = s.institution_id as string;
    const cur = stats.get(id) ?? { sets: 0, members: 0, latest: null };
    cur.sets += 1;
    cur.members += Number(s.member_count ?? 0);
    if (!cur.latest || String(s.created_at) > cur.latest) cur.latest = String(s.created_at);
    stats.set(id, cur);
  }

  const rows: SchoolRow[] = (institutions ?? []).map((i) => ({
    id: i.id as string,
    name: i.name as string,
    short_name: (i.short_name as string | null) ?? "",
    aka: ((i.aka as string[] | null) ?? []).join(", "),
    type: i.type as string,
    city: (i.city as string | null) ?? "",
    state: (i.state as string | null) ?? "",
    website: (i.website as string | null) ?? "",
    founded_year: i.founded_year ? String(i.founded_year) : "",
    logo_url: (i.logo_url as string | null) ?? null,
    is_active: Boolean(i.is_active),
    sets: stats.get(i.id as string)?.sets ?? 0,
    members: stats.get(i.id as string)?.members ?? 0,
    latest_set: stats.get(i.id as string)?.latest ?? null,
  }));

  return (
    <div className="mx-auto min-h-dvh max-w-[64rem] px-4 py-6 sm:px-5 sm:py-8">
      <div className="flex items-center justify-between gap-3">
        <Logo href="/app" />
        <Link href="/platform" className="btn btn-quiet btn-sm">← SetHub admin</Link>
      </div>
      <div className="mt-6 sm:mt-8">
        <h1 className="t-h1">Schools</h1>
        <p className="mt-1 text-sm text-[var(--color-muted)]">
          The directory people search when they find their set. Add schools, fix their details, and add crests.
        </p>
      </div>
      <SchoolManager initial={rows} />
    </div>
  );
}
