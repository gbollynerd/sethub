import { plural } from "@/lib/format";
import { failBack, friendlyDbError } from "@/lib/form-errors";
import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { can, getWorkspace } from "@/lib/workspace";
import { Avatar, Badge, EmptyState, PageHeader, SectionHeader } from "@/components/ui";
import { Alert } from "@/components/forms";
import { IconHash, IconLock, IconPlus } from "@/components/icons";
import { slugify } from "@/lib/slug";
import { first } from "@/lib/rows";
import { DeleteGroupButton } from "@/components/community/delete-group-button";

export const metadata = { title: "Groups & committees" };
export const dynamic = "force-dynamic";

const KINDS = [
  { value: "committee", label: "Committee" },
  { value: "interest", label: "Interest group" },
  { value: "task_force", label: "Task force" },
  { value: "cohort", label: "Cohort" },
  { value: "chapter", label: "Chapter" },
  { value: "other", label: "Other" },
];

export default async function GroupsPage({
  params,
  searchParams,
}: {
  params: Promise<{ setId: string }>;
  searchParams: Promise<{ left?: string; joined?: string }>;
}) {
  const { setId } = await params;
  const { left, joined } = await searchParams;
  const ws = await getWorkspace(setId);
  const supabase = await createClient();
  const canManage = can(ws, "groups.create");

  const [{ data: groups }, { data: mine }] = await Promise.all([
    supabase
      .from("groups")
      .select("id, name, slug, kind, description, color, visibility, member_count, channel_id, department_id, set_departments ( name )")
      .eq("set_id", setId)
      .is("archived_at", null)
      .order("name"),
    supabase
      .from("group_members")
      .select("group_id, role")
      .eq("membership_id", ws.membershipId)
      .eq("status", "active"),
  ]);

  const myGroups = new Map((mine ?? []).map((g) => [g.group_id as string, g.role as string]));
  type GroupRow = NonNullable<typeof groups>[number];
  const all = (groups ?? []) as GroupRow[];
  const mineList = all.filter((g) => myGroups.has(g.id));
  const openList = all.filter((g) => !myGroups.has(g.id) && g.visibility !== "private");
  const privateOthers = all.filter((g) => !myGroups.has(g.id) && g.visibility === "private");

  // The set's #general, plus the general channel of each department the member is in.
  const myDeptIds = ws.set.departments_enabled ? ws.myDepartments.map((d) => d.id) : [];
  const [{ data: generalRows }, { data: deptRows }] = await Promise.all([
    supabase
      .from("channels")
      .select("id, name")
      .eq("set_id", setId)
      .eq("is_default", true)
      .is("department_id", null)
      .is("archived_at", null)
      .limit(1),
    myDeptIds.length
      ? supabase
          .from("channels")
          .select("id, name, department_id")
          .in("department_id", myDeptIds)
          .eq("is_announcement", false)
          .is("group_id", null)
          .is("archived_at", null)
          .like("name", "%general")
      : Promise.resolve({ data: [] as Array<{ id: string; name: string; department_id: string }> }),
  ]);
  const setChannels = [
    ...(generalRows ?? []).map((c) => ({
      id: c.id as string, name: c.name as string,
      blurb: `Everyone in ${ws.set.name}. Say hello, share news, ask anything.`,
    })),
    ...(deptRows ?? []).map((c) => ({
      id: c.id as string, name: c.name as string,
      blurb: `Everyone in ${ws.myDepartments.find((d) => d.id === c.department_id)?.name ?? "your department"}.`,
    })),
  ];

  async function joinGroup(formData: FormData) {
    "use server";
    const supabase = await createClient();
    const w = await getWorkspace(setId);
    const groupId = String(formData.get("group_id") ?? "");
    const name = String(formData.get("group_name") ?? "the group");
    const { error } = await supabase.from("group_members").upsert(
      { group_id: groupId, membership_id: w.membershipId, role: "member", status: "active" },
      { onConflict: "group_id,membership_id" },
    );
    if (error) failBack(`/s/${setId}/community/groups`, friendlyDbError(error));
    revalidatePath(`/s/${setId}/community/groups`);
    redirect(`/s/${setId}/community/groups?joined=${encodeURIComponent(name)}`);
  }

  function renderCard(g: GroupRow) {
    const role = myGroups.get(g.id);
    const dept = first(g.set_departments) as { name: string } | null;
    const canDelete =
      can(ws, "groups.create", g.department_id as string | null) ||
      can(ws, "groups.manage", g.department_id as string | null);
    const isOpen = g.visibility !== "private";
    return (
      <article key={g.id} className="card flex flex-col p-5">
        <div className="flex items-start gap-3">
          <span
            className="grid h-11 w-11 shrink-0 place-items-center rounded-[var(--radius-md)] font-display text-sm font-bold text-white"
            style={{ background: g.color ?? "var(--color-brand)" }}
          >
            {g.name.split(" ").map((w: string) => w[0]).join("").slice(0, 2).toUpperCase()}
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="truncate font-display text-[0.98rem] font-semibold">
              <Link href={`/s/${setId}/community/groups/${g.id}`} className="hover:underline">{g.name}</Link>
            </h2>
            <p className="text-sm capitalize text-[var(--color-muted)]">{g.kind.replace(/_/g, " ")}</p>
          </div>
          {!isOpen ? <IconLock size={16} className="shrink-0 text-[var(--color-subtle)]" aria-label="Private" /> : null}
        </div>

        {g.description ? (
          <p className="mt-3 line-clamp-2 flex-1 text-sm text-[var(--color-muted)]">{g.description}</p>
        ) : <div className="flex-1" />}

        <div className="mt-3 flex flex-wrap gap-1.5">
          <Badge icon="people">{plural(g.member_count, "member")}</Badge>
          {dept ? <Badge tone="plum">{dept.name}</Badge> : null}
          {role ? <Badge tone="brand">{role === "member" ? "You're a member" : role}</Badge> : null}
        </div>

        <div className="mt-4 flex gap-2">
          {role ? (
            <>
              <Link href={`/s/${setId}/community/groups/${g.id}`} className="btn btn-ghost btn-sm flex-1">View group</Link>
              {g.channel_id ? (
                <Link href={`/s/${setId}/chat/${g.channel_id}`} className="btn btn-soft btn-sm flex-1">
                  <IconHash size={14} /> Channel
                </Link>
              ) : null}
            </>
          ) : isOpen ? (
            <>
              <Link href={`/s/${setId}/community/groups/${g.id}`} className="btn btn-ghost btn-sm flex-1">View</Link>
              <form action={joinGroup} className="flex-1">
                <input type="hidden" name="group_id" value={g.id} />
                <input type="hidden" name="group_name" value={g.name} />
                <button className="btn btn-primary btn-sm w-full">Join</button>
              </form>
            </>
          ) : (
            <Link href={`/s/${setId}/community/groups/${g.id}`} className="btn btn-ghost btn-sm flex-1">Manage members</Link>
          )}
        </div>
        {canDelete ? <DeleteGroupButton groupId={g.id} groupName={g.name} /> : null}
      </article>
    );
  }

  async function createGroup(formData: FormData) {
    "use server";
    const supabase = await createClient();
    const workspace = await getWorkspace(setId);
    if (!can(workspace, "groups.create")) return;

    const name = String(formData.get("name") ?? "").trim();
    if (!name) return;

    const { data: created, error: createError } = await supabase.from("groups").insert({
      set_id: setId,
      name,
      slug: slugify(name),
      kind: String(formData.get("kind") ?? "committee"),
      description: String(formData.get("description") ?? "").trim() || null,
      visibility: formData.get("private") ? "private" : "public",
      auto_channel: true,
      created_by: workspace.userId,
    }).select("id").single();
    if (createError) failBack(`/s/${setId}/community/groups`, friendlyDbError(createError));
    // The creator chairs the new group.
    if (created) {
      await supabase.from("group_members").insert({ group_id: created.id, membership_id: workspace.membershipId, role: "chair" });
    }

    redirect(created ? `/s/${setId}/community/groups/${created.id}` : `/s/${setId}/community/groups`);
  }

  return (
    <div className="mx-auto max-w-[76rem]">
      <PageHeader
        eyebrow={ws.set.name}
        title="Groups & committees"
        description="Committees and interest groups in your set. Join an open group, or open a committee you've been added to."
      />

      {left ? (
        <div className="mb-5">
          <Alert tone="success">You left {left.slice(0, 80)}. An admin or its chair can add you back any time.</Alert>
        </div>
      ) : null}
      {joined ? (
        <div className="mb-5">
          <Alert tone="success">You joined {joined.slice(0, 80)}. Its channel is now in your Chat.</Alert>
        </div>
      ) : null}

      {/* Everyone's channels: no list of members needed, the whole set is in them. */}
      {setChannels.length ? (
        <section className="mb-8">
          <div className="grid gap-3 sm:grid-cols-2">
            {setChannels.map((c) => (
              <Link
                key={c.id}
                href={`/s/${setId}/chat/${c.id}`}
                className="card group flex items-center gap-3.5 p-4 transition hover:border-[var(--color-line-strong)]"
              >
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[var(--radius-md)] bg-[var(--color-brand-soft)] text-[var(--color-brand-dark)]">
                  <IconHash size={20} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-display text-[0.98rem] font-semibold">#{c.name}</span>
                  <span className="block text-sm text-[var(--color-muted)]">{c.blurb}</span>
                </span>
                <span className="btn btn-soft btn-sm shrink-0">Open</span>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      {mineList.length ? (
        <section className="mb-10">
          <SectionHeader title="Your groups" hint={plural(mineList.length, "group")} />
          <div className="stagger grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {mineList.map((g) => renderCard(g))}
          </div>
        </section>
      ) : null}

      <section className="mb-10">
        <SectionHeader title="Open groups" hint="Anyone in the set can join these" />
        {openList.length ? (
          <div className="stagger grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {openList.map((g) => renderCard(g))}
          </div>
        ) : (
          <EmptyState
            icon="community"
            title={(groups ?? []).length ? "No other open groups right now" : "No groups yet"}
            description={
              canManage
                ? "Create a committee or group below. Leave it open so members can join, or make it private and add people yourself."
                : mineList.length
                  ? "You're in every open group. New ones will show up here when your EXCO creates them."
                  : "When your EXCO creates a group that's open to join, it shows up here. Committees you're added to appear under Your groups."
            }
          />
        )}
      </section>

      {privateOthers.length ? (
        <section className="mb-10">
          <SectionHeader title="Private groups" hint="Only you as an admin and their members can see these" />
          <div className="stagger grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {privateOthers.map((g) => renderCard(g))}
          </div>
        </section>
      ) : null}

      {canManage ? (
        <section>
          <SectionHeader title="Create a group" hint="A private channel is created alongside it automatically" />
          <form action={createGroup} className="card grid gap-4 p-5 sm:grid-cols-2">
            <div>
              <label className="field-label" htmlFor="name">Group name</label>
              <input id="name" name="name" required className="field" placeholder="Electoral Committee" />
            </div>
            <div>
              <label className="field-label" htmlFor="kind">Type</label>
              <select id="kind" name="kind" className="field">
                {KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="field-label" htmlFor="description">Purpose</label>
              <input id="description" name="description" className="field" placeholder="Runs the 2026 EXCO election end to end" />
            </div>
            <label className="flex cursor-pointer items-center gap-2.5 text-sm sm:col-span-2">
              <input type="checkbox" name="private" className="h-4 w-4 accent-[var(--color-brand)]" />
              Private: only members you add can see it
            </label>
            <button className="btn btn-primary sm:col-span-2">
              <IconPlus size={16} /> Create group
            </button>
          </form>
        </section>
      ) : null}
    </div>
  );
}
