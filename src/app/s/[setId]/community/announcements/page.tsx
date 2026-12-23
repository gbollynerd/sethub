import { Pagination } from "@/components/pagination";
import { readPaging } from "@/lib/paging";
import { createClient } from "@/lib/supabase/server";
import { can, getWorkspace } from "@/lib/workspace";
import { PageHeader } from "@/components/ui";
import { AnnouncementList } from "@/components/lists";
import { AnnouncementComposer } from "@/components/community/announcement-composer";
import { first } from "@/lib/rows";
import { WeeklyDigest } from "@/components/community/weekly-digest";
import { headers } from "next/headers";
import Link from "next/link";
import { IconMegaphone } from "@/components/icons";

export const metadata = { title: "Announcements" };
export const dynamic = "force-dynamic";

export default async function AnnouncementsPage({ params, searchParams }: { params: Promise<{ setId: string }>; searchParams: Promise<{ page?: string }> }) {
  const { setId } = await params;
  const sp = await searchParams;
  const ws = await getWorkspace(setId);
  const supabase = await createClient();
  const pg = readPaging(sp, { allowed: [20], defaultPer: 20 });

  const { data: data, count: dataTotal } = await supabase
    .from("announcements")
    .select("id, title, summary, body, priority, publish_at, is_pinned, department_id, created_by, set_departments ( name, color ), profiles!announcements_created_by_fkey ( display_name )", { count: "exact" })
    .eq("set_id", setId)
    .order("is_pinned", { ascending: false })
    .order("publish_at", { ascending: false })
    .range(pg.from, pg.to);

  // The set-wide #announcements channel, where notices can be discussed live.
  const { data: annChannel } = await supabase
    .from("channels")
    .select("id, name")
    .eq("set_id", setId)
    .eq("is_announcement", true)
    .is("department_id", null)
    .is("group_id", null)
    .is("archived_at", null)
    .order("created_at")
    .limit(1)
    .maybeSingle();

  // Weekly round-up for the WhatsApp group (PRO / anyone who can post).
  let digest: string | null = null;
  if (can(ws, "announcements.create")) {
    const h = await headers();
    const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
    const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString();
    const in14 = new Date(Date.now() + 14 * 864e5).toISOString();
    const [{ data: joined }, { data: events }, { data: polls }, { data: bdays }] = await Promise.all([
      supabase.from("set_memberships").select("id, profiles!set_memberships_user_id_fkey ( display_name )").eq("set_id", setId).eq("status", "active").gte("joined_at", weekAgo).limit(20),
      supabase.from("events").select("id, title, starts_at").eq("set_id", setId).gte("starts_at", new Date().toISOString()).lte("starts_at", in14).order("starts_at").limit(5),
      supabase.from("polls").select("id, question").eq("set_id", setId).eq("status", "open").limit(3),
      supabase.rpc("set_birthdays", { p_set: setId, p_days: 7 }),
    ]);
    const recent = (data ?? []).filter((a) => (a.publish_at as string) >= weekAgo).slice(0, 4);
    const fmt = (d: string) => new Date(d).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "Africa/Lagos" });
    const lines: string[] = [`*This week on SetHub — ${ws.set.institution.short_name ?? ws.set.institution.name} ${ws.set.name}* 📣`, ""];
    if (recent.length) lines.push("*Announcements*", ...recent.map((a) => `• ${a.title}`), "");
    if (events?.length) lines.push("*Coming up*", ...events.map((e) => `• ${e.title} — ${fmt(e.starts_at as string)}`), "");
    if (polls?.length) lines.push("*Have your say*", ...polls.map((p) => `• ${p.question}`), "");
    const bd = (bdays ?? []) as Array<{ name: string; birth_month: number; birth_day: number; is_today: boolean }>;
    if (bd.length) lines.push("*Birthdays this week* 🎂", ...bd.map((b) => `• ${b.name}${b.is_today ? " — today!" : ` — ${b.birth_day}/${b.birth_month}`}`), "");
    if (joined?.length) {
      const names = joined.map((j) => (first(j.profiles as unknown as { display_name: string | null }) as { display_name: string | null } | null)?.display_name).filter(Boolean);
      lines.push(`*Welcome* to ${names.length} new member${names.length === 1 ? "" : "s"}: ${names.slice(0, 8).join(", ")}${names.length > 8 ? " and more" : ""} 👋`, "");
    }
    if (lines.length <= 2) lines.push("A quiet week. Catch up on the directory, events and dues on SetHub.", "");
    lines.push(`Open SetHub: ${origin}/s/${setId}`, "Not on SetHub yet? Ask an EXCO member for the invite link.");
    digest = lines.join("\n");
  }

  const items = (data ?? []).map((a) => ({
    id: a.id as string,
    title: a.title as string,
    summary: a.summary as string | null,
    body: a.body as string | null,
    priority: a.priority as string,
    publish_at: a.publish_at as string,
    is_pinned: a.is_pinned as boolean,
    created_by: a.created_by as string | null,
    department: first(a.set_departments) as { name: string; color: string | null } | null,
    author: (first(a.profiles) as { display_name: string | null } | null)?.display_name ?? null,
  }));

  return (
    <div className="mx-auto max-w-[76rem]">
      <PageHeader
        eyebrow={ws.set.name}
        title="Announcements"
        description={can(ws, "announcements.create")
          ? "Official notices for your set. After posting, you can share an announcement to WhatsApp."
          : "Official notices for your set."}
        action={
          annChannel ? (
            <Link href={`/s/${setId}/chat/${annChannel.id}`} className="btn btn-soft btn-sm">
              <IconMegaphone size={15} /> Open #{annChannel.name as string}
            </Link>
          ) : undefined
        }
      />
      {digest ? <WeeklyDigest text={digest} /> : null}
      {can(ws, "announcements.create") ? (
        <div className="mb-6">
          <AnnouncementComposer setId={setId} />
        </div>
      ) : null}
      <AnnouncementList setId={setId} items={items} canManage={can(ws, "announcements.manage")} viewerId={ws.userId} />
      <Pagination path={`/s/${setId}/community/announcements`} searchParams={sp as Record<string, string | undefined>} page={pg.page} per={pg.per} total={dataTotal ?? 0} noun="announcements" />
    </div>
  );
}
