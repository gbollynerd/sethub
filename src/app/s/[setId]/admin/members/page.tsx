import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { can, getWorkspace } from "@/lib/workspace";
import { Avatar, Badge, EmptyState, PageHeader, StatTile, Table, Td, Tr } from "@/components/ui";
import { IconCheck, IconClose, IconUserPlus } from "@/components/icons";
import { LiveSearch } from "@/components/filters";
import { first } from "@/lib/rows";
import { formatDate, titleCase } from "@/lib/format";
import { ConfirmSubmit } from "@/components/forms";
import { fillTemplate, readSettings } from "@/lib/set-settings";
import { Pagination } from "@/components/pagination";
import { clampPage, readPaging } from "@/lib/paging";

export const metadata = { title: "Manage members" };
export const dynamic = "force-dynamic";

export default async function AdminMembersPage({
  params,
  searchParams,
}: {
  params: Promise<{ setId: string }>;
  searchParams: Promise<{ status?: string; q?: string; page?: string; per?: string }>;
}) {
  const { setId } = await params;
  const sp = await searchParams;
  const ws = await getWorkspace(setId);
  const supabase = await createClient();

  const canApprove = can(ws, "members.approve");
  const canRemove = can(ws, "members.remove");
  const canSuspend = can(ws, "members.suspend");
  if (!canApprove && !canRemove && !canSuspend && !can(ws, "members.edit_profile")) redirect(`/s/${setId}`);

  const status = sp.status ?? "active";

  let query = supabase
    .from("set_memberships")
    .select(
      `id, user_id, status, nickname, course, class_arm, joined_at, verification, is_founder,
       department_id, profiles!set_memberships_user_id_fkey ( display_name, avatar_url, email, phone ), set_departments ( name )`,
    )
    .eq("set_id", setId)
    .order("joined_at", { ascending: false })
    .limit(5000);

  if (status !== "all") query = query.eq("status", status);

  const [{ data: members }, counts, { data: sids }] = await Promise.all([
    query,
    Promise.all([
      supabase.from("set_memberships").select("id", { count: "exact", head: true }).eq("set_id", setId).eq("status", "active"),
      supabase.from("set_memberships").select("id", { count: "exact", head: true }).eq("set_id", setId).eq("status", "pending"),
      supabase.from("set_memberships").select("id", { count: "exact", head: true }).eq("set_id", setId).eq("status", "suspended"),
      supabase.from("set_memberships").select("id", { count: "exact", head: true }).eq("set_id", setId).eq("status", "removed"),
    ]),
    supabase.rpc("member_student_ids", { p_set: setId }),
  ]);
  const studentIds = new Map(
    ((sids ?? []) as Array<{ membership_id: string; student_id: string }>).map((r) => [r.membership_id, r.student_id]),
  );

  const [activeCount, pendingCount, suspendedCount, removedCount] = counts.map((c) => c.count ?? 0);

  async function updateStatus(formData: FormData) {
    "use server";
    const supabase = await createClient();
    const workspace = await getWorkspace(setId);
    const membershipId = String(formData.get("membership_id") ?? "");
    const next = String(formData.get("next") ?? "");

    if (!membershipId || !next) return;
    if (!["active", "removed", "rejected", "suspended"].includes(next)) return;
    if (next === "active" && !can(workspace, "members.approve")) return;
    if (["removed", "rejected"].includes(next) && !can(workspace, "members.remove")) return;
    if (next === "suspended" && !can(workspace, "members.suspend")) return;

    const { data: target } = await supabase
      .from("set_memberships")
      .select("user_id, status, profiles!set_memberships_user_id_fkey ( display_name, first_name )")
      .eq("id", membershipId)
      .eq("set_id", setId)
      .maybeSingle();

    if (!target) return;
    if (["removed", "rejected", "suspended"].includes(next) && target.user_id === workspace.userId) return;
    if (target.user_id === workspace.set.owner_id && next !== "active") return;

    const { error } = await supabase
      .from("set_memberships")
      .update({
        status: next,
        approved_by: next === "active" ? workspace.userId : null,
        approved_at: next === "active" ? new Date().toISOString() : null,
      })
      .eq("id", membershipId)
      .eq("set_id", setId);

    if (error) return;

    // Automation: welcome newly approved members in the main channel.
    if (next === "active" && target.status === "pending") {
      const { data: setRow } = await supabase.from("sets").select("settings").eq("id", setId).maybeSingle();
      const settings = readSettings(setRow?.settings);
      if (settings.automations.welcomeNewMembers) {
        const tpl = settings.templates.find((t) => t.id === settings.automations.welcomeTemplateId) ?? settings.templates.find((t) => t.kind === "welcome");
        const { data: channel } = await supabase
          .from("channels")
          .select("id")
          .eq("set_id", setId)
          .is("department_id", null)
          .is("archived_at", null)
          .order("is_default", { ascending: false })
          .limit(1)
          .maybeSingle();
        const prof = (Array.isArray(target.profiles) ? target.profiles[0] : target.profiles) as { display_name: string | null; first_name: string | null } | null;
        if (tpl && channel) {
          const body = fillTemplate(tpl.body, {
            name: prof?.display_name ?? "our newest member",
            first: prof?.first_name ?? prof?.display_name ?? "friend",
            set: `${workspace.set.institution.short_name ?? workspace.set.institution.name} ${workspace.set.name}`,
          });
          await supabase.from("messages").insert({
            channel_id: channel.id,
            membership_id: workspace.membershipId,
            author_id: workspace.userId,
            body,
            body_plain: body,
            kind: "text",
          });
        }
      }
    }

    await supabase.rpc("log_audit", {
      p_set: setId,
      p_action: `member.${next}`,
      p_entity_type: "membership",
      p_entity_id: membershipId,
      p_label: null,
      p_summary: `Membership set to ${next}`,
      p_dept: null,
      p_before: null,
      p_after: null,
    });

    revalidatePath(`/s/${setId}/admin/members`);
  }

  const allRows = (members ?? [])
    .map((m) => {
      const p = first(m.profiles) as
        | { display_name: string | null; avatar_url: string | null; email: string; phone: string | null }
        | null;
      const dept = first(m.set_departments) as { name: string } | null;
      return {
        id: m.id as string,
        userId: m.user_id as string,
        status: m.status as string,
        name: p?.display_name ?? "Member",
        avatar: p?.avatar_url ?? null,
        email: p?.email ?? "",
        phone: p?.phone ?? null,
        nickname: m.nickname as string | null,
        course: (m.course ?? m.class_arm) as string | null,
        studentId: studentIds.get(m.id as string) ?? null,
        joined: m.joined_at as string,
        department: dept?.name ?? null,
        verification: m.verification as string,
        isFounder: m.is_founder as boolean,
      };
    })
    .filter((r) => {
      const q = (sp.q ?? "").trim().toLowerCase();
      return !q || [r.name, r.email, r.nickname, r.studentId].some((v) => (v ?? "").toLowerCase().includes(q));
    });
  const paging = readPaging(sp, { allowed: [25, 50, 100], defaultPer: 50 });
  const { page, from } = clampPage(paging.page, paging.per, allRows.length);
  const rows = allRows.slice(from, from + paging.per);

  const tabs = [
    ["active", `Active (${activeCount})`],
    ["pending", `Pending (${pendingCount})`],
    ["suspended", `Suspended (${suspendedCount})`],
    ["removed", `Removed (${removedCount})`],
    ["all", "Everyone"],
  ] as const;

  return (
    <div className="mx-auto max-w-[76rem]">
      <PageHeader
        eyebrow={ws.set.name}
        title="Manage members"
        description="Approve join requests, update member details, and suspend or remove members."
        action={
          <Link href={`/s/${setId}/admin/invites`} className="btn btn-primary btn-sm">
            <IconUserPlus size={15} /> Invite members
          </Link>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatTile label="Active" value={activeCount} icon="people" tone="brand" />
        <StatTile label="Awaiting approval" value={pendingCount} icon="clock" tone={pendingCount ? "critical" : "positive"} />
        <StatTile label="Suspended" value={suspendedCount} icon="lock" tone="caution" />
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap gap-2">
          {tabs.map(([value, label]) => (
            <Link
              key={value}
              href={`/s/${setId}/admin/members?status=${value}`}
              className={`chip transition ${status === value ? "chip-brand" : "hover:border-[var(--color-ink)]"}`}
            >
              {label}
            </Link>
          ))}
        </div>
        <LiveSearch size="sm" placeholder="Search name, email or student number" className="w-full sm:ml-auto sm:w-72" />
      </div>

      {rows.length === 0 ? (
        <EmptyState
          icon="people"
          title={status === "pending" ? "No requests waiting" : "No members in this list"}
          description={
            status === "pending"
              ? "Every join request has been dealt with."
              : "Invite your classmates and they will show up here."
          }
        />
      ) : (
        <Table headers={["Member", "Set profile", "Department", "Joined", "Status", "Actions"]}>
          {rows.map((r) => (
            <Tr key={r.id}>
              <Td>
                <Link href={`/s/${setId}/people/${r.id}`} className="flex items-center gap-3">
                  <Avatar name={r.name} src={r.avatar} size={36} />
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{r.name}</span>
                    <span className="block truncate text-xs text-[var(--color-subtle)]">{r.email}</span>
                  </span>
                </Link>
              </Td>
              <Td className="max-w-[12rem] truncate text-[var(--color-muted)]">
                {r.nickname ? `“${r.nickname}”` : ""}
                {r.course ? <span className="block truncate text-xs">{r.course}</span> : null}
                {can(ws, "members.view_student_id") && r.studentId ? (
                  <span className="block truncate text-xs text-[var(--color-subtle)]">ID {r.studentId}</span>
                ) : null}
              </Td>
              <Td>{r.department ? <Badge tone="plum">{r.department}</Badge> : <span className="text-[var(--color-subtle)]">—</span>}</Td>
              <Td className="whitespace-nowrap text-[var(--color-muted)]">{formatDate(r.joined)}</Td>
              <Td>
                <span className="flex flex-wrap gap-1.5">
                  <Badge
                    tone={
                      r.status === "active" ? "positive"
                      : r.status === "pending" ? "caution"
                      : r.status === "suspended" || r.status === "removed" ? "critical" : "default"
                    }
                  >
                    {titleCase(r.status)}
                  </Badge>
                  {r.isFounder ? <Badge tone="brand">Founder</Badge> : null}
                </span>
              </Td>
              <Td>
                <div className="flex flex-wrap justify-end gap-1.5">
                  {r.status === "pending" && canApprove ? (
                    <>
                      <form action={updateStatus}>
                        <input type="hidden" name="membership_id" value={r.id} />
                        <input type="hidden" name="next" value="active" />
                        <button className="btn btn-soft btn-sm whitespace-nowrap">
                          <IconCheck size={14} /> Approve
                        </button>
                      </form>
                      <form action={updateStatus}>
                        <input type="hidden" name="membership_id" value={r.id} />
                        <input type="hidden" name="next" value="rejected" />
                        <button className="btn btn-quiet btn-sm whitespace-nowrap">
                          <IconClose size={14} /> Decline
                        </button>
                      </form>
                    </>
                  ) : null}
                  {r.status === "active" && canSuspend && r.userId !== ws.userId && r.userId !== ws.set.owner_id ? (
                    <ConfirmSubmit
                      action={updateStatus}
                      fields={{ membership_id: r.id, next: "suspended" }}
                      label="Suspend"
                      confirm={`Suspend ${r.name}? They lose access immediately and can't rejoin until you restore them.`}
                    />
                  ) : null}
                  {["suspended", "removed"].includes(r.status) && canApprove ? (
                    <form action={updateStatus}>
                      <input type="hidden" name="membership_id" value={r.id} />
                      <input type="hidden" name="next" value="active" />
                      <button className="btn btn-soft btn-sm whitespace-nowrap">Restore</button>
                    </form>
                  ) : null}
                  {["active", "suspended"].includes(r.status) && canRemove && r.userId !== ws.userId && r.userId !== ws.set.owner_id ? (
                    <ConfirmSubmit
                      action={updateStatus}
                      fields={{ membership_id: r.id, next: "removed" }}
                      label="Remove"
                      tone="critical"
                      confirm={`Remove ${r.name} from the set? If they come back with an invite link, an admin will have to approve them again.`}
                    />
                  ) : null}
                </div>
              </Td>
            </Tr>
          ))}
        </Table>
      )}
      <Pagination
        path={`/s/${setId}/admin/members`}
        searchParams={sp as Record<string, string | undefined>}
        page={page} per={paging.per} total={allRows.length} noun="members"
      />
    </div>
  );
}
