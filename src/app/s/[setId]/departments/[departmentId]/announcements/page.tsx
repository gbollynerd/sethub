import { createClient } from "@/lib/supabase/server";
import { getWorkspace } from "@/lib/workspace";
import { SectionHeader } from "@/components/ui";
import { AnnouncementList } from "@/components/lists";
import { AnnouncementComposer } from "@/components/community/announcement-composer";
import Link from "next/link";
import { IconMegaphone } from "@/components/icons";

export const metadata = { title: "Department announcements" };
export const dynamic = "force-dynamic";

export default async function DepartmentAnnouncementsPage({
  params,
}: {
  params: Promise<{ setId: string; departmentId: string }>;
}) {
  const { setId, departmentId } = await params;
  const ws = await getWorkspace(setId);
  const supabase = await createClient();
  const canPost =
    ws.departmentAdminIds.includes(departmentId) ||
    ws.permissions.includes("announcements.create") ||
    ws.isOwner;

  const [{ data: annChannel }] = await Promise.all([
    supabase
      .from("channels")
      .select("id, name")
      .eq("department_id", departmentId)
      .eq("is_announcement", true)
      .is("archived_at", null)
      .order("created_at")
      .limit(1)
      .maybeSingle(),
  ]);

  const { data } = await supabase
    .from("announcements")
    .select("id, title, summary, body, priority, publish_at, is_pinned, created_by")
    .eq("department_id", departmentId)
    .order("is_pinned", { ascending: false })
    .order("publish_at", { ascending: false })
    .limit(50);

  return (
    <div className="space-y-6">
      {canPost ? (
        <AnnouncementComposer setId={setId} departmentId={departmentId} scopeLabel="this department" />
      ) : null}
      <div>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <SectionHeader title="Announcements" hint="Visible only to members of this department" />
          {annChannel ? (
            <Link href={`/s/${setId}/chat/${annChannel.id}`} className="btn btn-soft btn-sm">
              <IconMegaphone size={15} /> Open #{annChannel.name as string}
            </Link>
          ) : null}
        </div>
        <AnnouncementList
          setId={setId}
          items={(data ?? []).map((a) => ({ ...a, department: null }))}
          emptyHint={canPost ? "Post notices that only this department sees." : "Notices for this department will appear here."}
          canManage={
            ws.isOwner ||
            ws.departmentAdminIds.includes(departmentId) ||
            ws.permissions.includes("announcements.manage")
          }
          viewerId={ws.userId}
        />
      </div>
    </div>
  );
}
