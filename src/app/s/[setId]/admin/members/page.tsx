import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { can, getWorkspace } from "@/lib/workspace";
import { Avatar, Badge, EmptyState, PageHeader, StatTile, Table, Td, Tr, type TableHeader } from "@/components/ui";
import { IconCheck, IconChevronDown, IconChevronUp, IconClose, IconUserPlus } from "@/components/icons";
import { LiveSearch } from "@/components/filters";
import { first } from "@/lib/rows";
import { formatDate, formatDateTime, relativeTime, titleCase } from "@/lib/format";
import { ConfirmSubmit } from "@/components/forms";
import { fillTemplate, readSettings } from "@/lib/set-settings";
import { Pagination } from "@/components/pagination";
import { clampPage, readPaging, withParams } from "@/lib/paging";
import { MemberColumnPicker } from "@/components/admin/member-columns";
import { ActiveMemberFilters, MemberFilterButton } from "@/components/admin/member-filters";
import { decodeFilters, passes, type FilterColumn, type FilterKind } from "@/lib/member-filters";

// Optional columns, in display order. Member and Actions always show.
const COLUMN_COOKIE = "sh_member_cols";
const DEFAULT_COLUMNS = ["profile", "department", "joined", "last_login", "last_active", "status"];

export const metadata = { title: "Manage members" };
export const dynamic = "force-dynamic";

export default async function AdminMembersPage({
  params,
  searchParams,
}: {
  params: Promise<{ setId: string }>;
  searchParams: Promise<{ status?: string; q?: string; page?: string; per?: string; f?: string; sort?: string; dir?: string }>;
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
       department_id, profiles!set_memberships_user_id_fkey ( display_name, avatar_url, email, phone ), set_departments ( name ),
       institution_houses ( name ), institution_hostels ( name )`,
    )
    .eq("set_id", setId)
    .order("joined_at", { ascending: false })
    .limit(5000);

  if (status !== "all") query = query.eq("status", status);

  const [{ data: members }, counts, { data: sids }, { data: seen }, cookieStore] = await Promise.all([
    query,
    Promise.all([
      supabase.from("set_memberships").select("id", { count: "exact", head: true }).eq("set_id", setId).eq("status", "active"),
      supabase.from("set_memberships").select("id", { count: "exact", head: true }).eq("set_id", setId).eq("status", "pending"),
      supabase.from("set_memberships").select("id", { count: "exact", head: true }).eq("set_id", setId).eq("status", "suspended"),
      supabase.from("set_memberships").select("id", { count: "exact", head: true }).eq("set_id", setId).eq("status", "removed"),
    ]),
    supabase.rpc("member_student_ids", { p_set: setId }),
    supabase.rpc("member_last_active", { p_set: setId }),
    cookies(),
  ]);
  const lastSeen = new Map(
    ((seen ?? []) as Array<{ membership_id: string; last_sign_in_at: string | null; last_active_at: string | null }>).map((r) => [
      r.membership_id,
      r,
    ]),
  );

  // Columns this admin can choose from. Department, house and hostel only
  // appear when the set or school uses them.
  const canSeeIds = can(ws, "members.view_student_id");
  const columnOptions = [
    { key: "profile", label: "Set profile" },
    canSeeIds ? { key: "student_id", label: "Student ID" } : null,
    { key: "phone", label: "Phone" },
    ws.set.departments_enabled ? { key: "department", label: "Department" } : null,
    ws.set.institution.has_houses ? { key: "house", label: "House" } : null,
    ws.set.institution.has_hostels ? { key: "hostel", label: "Hostel" } : null,
    { key: "joined", label: "Joined" },
    { key: "last_login", label: "Last login" },
    { key: "last_active", label: "Last active" },
    { key: "status", label: "Status" },
  ].filter((c): c is { key: string; label: string } => c !== null);
  const saved = cookieStore.get(COLUMN_COOKIE)?.value;
  const wanted = saved ? decodeURIComponent(saved).split(",") : DEFAULT_COLUMNS;
  const cols = columnOptions.filter((c) => wanted.includes(c.key));
  const show = (key: string) => cols.some((c) => c.key === key);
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
      if (settings.automations.welcomeNewMembers && !workspace.visiting) {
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
    // Logged by the audit trigger on this table (migration 0066).

    revalidatePath(`/s/${setId}/admin/members`);
  }

  const mapped = (members ?? [])
    .map((m) => {
      const p = first(m.profiles) as
        | { display_name: string | null; avatar_url: string | null; email: string; phone: string | null }
        | null;
      const dept = first(m.set_departments) as { name: string } | null;
      const house = first(m.institution_houses) as { name: string } | null;
      const hostel = first(m.institution_hostels) as { name: string } | null;
      const seenRow = lastSeen.get(m.id as string);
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
        house: house?.name ?? null,
        hostel: hostel?.name ?? null,
        lastLogin: seenRow?.last_sign_in_at ?? null,
        lastActive: seenRow?.last_active_at ?? null,
        verification: m.verification as string,
        isFounder: m.is_founder as boolean,
      };
    })
    ;

  // Column filters: any column the admin could show, plus name and email.
  // Choice columns offer the values that actually occur in this set.
  const distinct = (vals: Array<string | null>) =>
    [...new Set(vals.filter((v): v is string => !!v))].sort((a, b) => a.localeCompare(b));
  const KIND: Record<string, FilterKind> = {
    profile: "text", student_id: "text", phone: "text",
    department: "choice", house: "choice", hostel: "choice", status: "choice",
    joined: "date", last_login: "date", last_active: "date",
  };
  const CHOICES: Record<string, string[]> = {
    department: distinct(mapped.map((r) => r.department)),
    house: distinct(mapped.map((r) => r.house)),
    hostel: distinct(mapped.map((r) => r.hostel)),
    status: distinct(mapped.map((r) => titleCase(r.status))),
  };
  const filterColumns: FilterColumn[] = [
    { key: "name", label: "Name", kind: "text" },
    { key: "email", label: "Email", kind: "text" },
    ...columnOptions.map((c) => ({ key: c.key, label: c.key === "profile" ? "Nickname or course" : c.label, kind: KIND[c.key] ?? "text", choices: CHOICES[c.key] })),
    { key: "founder", label: "Founder", kind: "choice" as const, choices: ["Yes", "No"] },
  ];
  const filters = decodeFilters(sp.f, filterColumns);
  const valueOf = (r: (typeof mapped)[number], key: string): string | null => {
    switch (key) {
      case "name": return r.name;
      case "email": return r.email;
      case "profile": return [r.nickname, r.course].filter(Boolean).join(" ");
      case "student_id": return r.studentId;
      case "phone": return r.phone;
      case "department": return r.department;
      case "house": return r.house;
      case "hostel": return r.hostel;
      case "status": return titleCase(r.status);
      case "joined": return r.joined;
      case "last_login": return r.lastLogin;
      case "last_active": return r.lastActive;
      case "founder": return r.isFounder ? "Yes" : "No";
      default: return null;
    }
  };
  const now = Date.now();
  const allRows = mapped.filter((r) => {
    const q = (sp.q ?? "").trim().toLowerCase();
    if (q && ![r.name, r.email, r.nickname, r.studentId].some((v) => (v ?? "").toLowerCase().includes(q))) return false;
    return filters.every((f) => {
      const kind = filterColumns.find((c) => c.key === f.col)?.kind ?? "text";
      return passes(valueOf(r, f.col), kind, f, now);
    });
  });

  // Sorting: any visible column (and the member's name) sorts ascending or
  // descending. Empty values always go to the bottom. With no choice made,
  // newest members come first, as before.
  const DATE_KEYS = new Set(["joined", "last_login", "last_active"]);
  const sortable = new Set(["name", ...cols.map((c) => c.key)]);
  const sortKey = sp.sort && sortable.has(sp.sort) ? sp.sort : "joined";
  const sortDir: "asc" | "desc" =
    sp.dir === "asc" || sp.dir === "desc" ? sp.dir : sp.sort && sortable.has(sp.sort) && !DATE_KEYS.has(sp.sort) ? "asc" : "desc";
  const collator = new Intl.Collator(undefined, { sensitivity: "base", numeric: true });
  allRows.sort((a, b) => {
    const va = valueOf(a, sortKey);
    const vb = valueOf(b, sortKey);
    const ea = va === null || va === "";
    const eb = vb === null || vb === "";
    if (ea || eb) return ea === eb ? collator.compare(a.name, b.name) : ea ? 1 : -1;
    const diff = DATE_KEYS.has(sortKey) ? Date.parse(va) - Date.parse(vb) : collator.compare(va, vb);
    if (diff === 0) return collator.compare(a.name, b.name);
    return sortDir === "asc" ? diff : -diff;
  });
  const sortHeader = (key: string, label: string): TableHeader => {
    const active = sortKey === key;
    const nextDir = active ? (sortDir === "asc" ? "desc" : "asc") : DATE_KEYS.has(key) ? "desc" : "asc";
    const Icon = active && sortDir === "asc" ? IconChevronUp : IconChevronDown;
    return {
      key,
      sort: active ? (sortDir === "asc" ? "ascending" : "descending") : "none",
      content: (
        <Link
          href={withParams(`/s/${setId}/admin/members`, sp as Record<string, string | undefined>, { sort: key, dir: nextDir, page: null })}
          className={`-mx-1 inline-flex min-h-8 items-center gap-1 rounded px-1 transition hover:text-[var(--color-ink)] ${active ? "text-[var(--color-ink)]" : ""}`}
          aria-label={`Sort by ${label}, ${nextDir === "asc" ? "ascending" : "descending"}`}
          scroll={false}
        >
          {label}
          <Icon size={13} className={active ? "" : "opacity-35"} />
        </Link>
      ),
    };
  };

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

      <div className="stat-grid mb-6 grid grid-cols-2 gap-3 sm:gap-4 sm:grid-cols-3">
        <StatTile label="Active" value={activeCount} icon="people" tone="brand" />
        <StatTile label="Awaiting approval" value={pendingCount} icon="clock" tone={pendingCount ? "critical" : "positive"} />
        <StatTile label="Suspended" value={suspendedCount} icon="lock" tone="caution" />
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap gap-2">
          {tabs.map(([value, label]) => (
            <Link
              key={value}
              href={withParams(`/s/${setId}/admin/members`, { f: sp.f, sort: sp.sort, dir: sp.dir }, { status: value })}
              className={`chip transition ${status === value ? "chip-brand" : "hover:border-[var(--color-ink)]"}`}
            >
              {label}
            </Link>
          ))}
        </div>
        <div className="flex w-full items-center gap-2 sm:ml-auto sm:w-auto">
          <LiveSearch size="sm" placeholder="Search name, email or student number" className="min-w-0 flex-1 sm:w-72 sm:flex-none" />
          <MemberFilterButton columns={filterColumns} filters={filters} />
          <MemberColumnPicker options={columnOptions} selected={cols.map((c) => c.key)} />
        </div>
      </div>
      <ActiveMemberFilters columns={filterColumns} filters={filters} />

      {rows.length === 0 ? (
        <EmptyState
          icon="people"
          title={filters.length || sp.q ? "No members match" : status === "pending" ? "No requests waiting" : "No members in this list"}
          description={
            filters.length || sp.q
              ? "Try removing a filter or changing the search."
              : status === "pending"
              ? "Every join request has been dealt with."
              : "Invite your classmates and they will show up here."
          }
        />
      ) : (
        <Table headers={[sortHeader("name", "Member"), ...cols.map((c) => sortHeader(c.key, c.label)), "Actions"]}>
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
              {show("profile") ? (
                <Td className="max-w-[12rem] truncate text-[var(--color-muted)]">
                  {r.nickname ? `“${r.nickname}”` : ""}
                  {r.course ? <span className="block truncate text-xs">{r.course}</span> : null}
                  {!show("student_id") && canSeeIds && r.studentId ? (
                    <span className="block truncate text-xs text-[var(--color-subtle)]">ID {r.studentId}</span>
                  ) : null}
                  {!r.nickname && !r.course ? <span className="text-[var(--color-subtle)]">—</span> : null}
                </Td>
              ) : null}
              {show("student_id") ? <Td className="whitespace-nowrap text-[var(--color-muted)]">{r.studentId ?? <Dash />}</Td> : null}
              {show("phone") ? <Td className="whitespace-nowrap text-[var(--color-muted)]">{r.phone ?? <Dash />}</Td> : null}
              {show("department") ? (
                <Td>{r.department ? <Badge tone="plum">{r.department}</Badge> : <Dash />}</Td>
              ) : null}
              {show("house") ? <Td className="whitespace-nowrap text-[var(--color-muted)]">{r.house ?? <Dash />}</Td> : null}
              {show("hostel") ? <Td className="whitespace-nowrap text-[var(--color-muted)]">{r.hostel ?? <Dash />}</Td> : null}
              {show("joined") ? <Td className="whitespace-nowrap text-[var(--color-muted)]">{formatDate(r.joined)}</Td> : null}
              {show("last_login") ? <Td className="whitespace-nowrap text-[var(--color-muted)]"><When at={r.lastLogin} /></Td> : null}
              {show("last_active") ? <Td className="whitespace-nowrap text-[var(--color-muted)]"><When at={r.lastActive} /></Td> : null}
              {show("status") ? (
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
              ) : null}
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

function Dash() {
  return <span className="text-[var(--color-subtle)]">—</span>;
}

function When({ at }: { at: string | null }) {
  if (!at) return <span className="text-[var(--color-subtle)]">Never</span>;
  return <time dateTime={at} title={formatDateTime(at)}>{relativeTime(at)}</time>;
}
