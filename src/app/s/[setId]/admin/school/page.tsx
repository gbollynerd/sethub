import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { can, getWorkspace } from "@/lib/workspace";
import { PageHeader } from "@/components/ui";
import { SchoolStructureEditor, type ClassRow, type HostelRow, type HouseRow } from "@/components/admin/school-structure-editor";

export const metadata = { title: "Classes, houses & hostels" };
export const dynamic = "force-dynamic";

export default async function SchoolStructurePage({ params }: { params: Promise<{ setId: string }> }) {
  const { setId } = await params;
  const ws = await getWorkspace(setId);
  if (!can(ws, "settings.manage") && !ws.isOwner) redirect(`/s/${setId}/admin`);
  const supabase = await createClient();
  const inst = ws.set.institution;

  const [{ data: houses }, { data: hostels }, { data: usage }, { count: setCount }, { data: classes }] = await Promise.all([
    supabase.from("institution_houses").select("id, name, color, motto, sort_order").eq("institution_id", inst.id).order("sort_order").order("name"),
    supabase.from("institution_hostels").select("id, name, gender, sort_order").eq("institution_id", inst.id).order("sort_order").order("name"),
    supabase.from("set_memberships").select("house_id, hostel_id, class_arm").eq("set_id", setId).eq("status", "active"),
    supabase.from("sets").select("id", { count: "exact", head: true }).eq("institution_id", inst.id),
    supabase.from("institution_classes").select("id, name, sort_order").eq("institution_id", inst.id).order("sort_order").order("name"),
  ]);

  const houseCount = new Map<string, number>();
  const hostelCount = new Map<string, number>();
  const classCount = new Map<string, number>();
  // What members typed, one spelling per class ("SS3 GREEN" and "SS3 Green" are the same).
  const typed = new Map<string, string>();
  for (const u of usage ?? []) {
    const cls = ((u.class_arm as string | null) ?? "").trim();
    if (cls) {
      classCount.set(cls.toLowerCase(), (classCount.get(cls.toLowerCase()) ?? 0) + 1);
      if (!typed.has(cls.toLowerCase())) typed.set(cls.toLowerCase(), cls);
    }
    if (u.house_id) houseCount.set(u.house_id, (houseCount.get(u.house_id) ?? 0) + 1);
    if (u.hostel_id) hostelCount.set(u.hostel_id, (hostelCount.get(u.hostel_id) ?? 0) + 1);
  }

  return (
    <div className="mx-auto max-w-[76rem]">
      <PageHeader
        eyebrow={inst.name}
        title={inst.has_departments ? "Houses & hostels" : "Classes, houses & hostels"}
        description="Add your school's lists. Members choose from this list on their set profile, and you can filter the directory by them."
      />
      <SchoolStructureEditor
        setId={setId}
        institutionId={inst.id}
        institutionName={inst.short_name ?? inst.name}
        hasHouses={inst.has_houses}
        hasHostels={inst.has_hostels}
        houses={(houses ?? []).map((h) => ({ ...h, members: houseCount.get(h.id) ?? 0 })) as HouseRow[]}
        hostels={(hostels ?? []).map((h) => ({ ...h, members: hostelCount.get(h.id) ?? 0 })) as HostelRow[]}
        classes={inst.has_departments ? null : ((classes ?? []).map((c) => ({ ...c, members: classCount.get((c.name as string).toLowerCase()) ?? 0 })) as ClassRow[])}
        typedClasses={[...typed.values()].sort((a, b) => a.localeCompare(b))}
        otherSets={Math.max(0, (setCount ?? 1) - 1)}
      />
    </div>
  );
}
