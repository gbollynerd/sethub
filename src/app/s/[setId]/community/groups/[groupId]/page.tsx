import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { can, getWorkspace } from "@/lib/workspace";
import { Avatar, Badge, Card, EmptyState, PageHeader, SectionHeader } from "@/components/ui";
import { Alert, ConfirmSubmit, SubmitButton } from "@/components/forms";
import { IconHash, IconLock } from "@/components/icons";
import { GroupRoleForm } from "@/components/community/group-role-form";
import { first } from "@/lib/rows";
import { titleCase } from "@/lib/format";
import { GROUP_ROLE_OPTIONS, groupRoleLabel, groupRoleRank, isGroupRole } from "@/lib/group-roles";

export const metadata = { title: "Group" };
export const dynamic = "force-dynamic";

function goBack(setId: string, groupId: string, error?: string): never {
  redirect(`/s/${setId}/community/groups/${groupId}${error ? `?error=${encodeURIComponent(error)}` : ""}`);
}

/**
 * Show the result of a change. A page that redirects to its own address
 * sometimes comes back blank, so refresh in place, and only redirect to add
 * or clear an error in the address.
 */
function done(setId: string, groupId: string, error: string | undefined, hadError: boolean) {
  if (error || hadError) goBack(setId, groupId, error);
  revalidatePath(`/s/${setId}/community/groups/${groupId}`);
}

export default async function GroupPage({
  params,
  searchParams,
}: {
  params: Promise<{ setId: string; groupId: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { setId, groupId } = await params;
  const sp = await searchParams;
  const ws = await getWorkspace(setId);
  const supabase = await createClient();

  const { data: group } = await supabase
    .from("groups")
    .select("id, name, kind, description, purpose, visibility, color, channel_id, department_id, member_count, set_departments ( name )")
    .eq("id", groupId)
    .eq("set_id", setId)
    .maybeSingle();
  if (!group) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <p className="font-display text-lg font-semibold">You don&rsquo;t have access to this group</p>
        <p className="mt-2 text-sm leading-relaxed text-[var(--color-muted)]">
          It may be private, or it may have been removed. Ask its chair or an admin to add you.
        </p>
        <Link href={`/s/${setId}/community/groups`} className="btn btn-primary btn-sm mt-5">All groups</Link>
      </div>
    );
  }

  const groupName = group.name as string;

  const canManage =
    can(ws, "groups.manage", group.department_id as string | null) ||
    can(ws, "groups.create", group.department_id as string | null);

  const [{ data: rows }, { data: setMembers }] = await Promise.all([
    supabase
      .from("group_members")
      .select("id, role, status, membership_id, set_memberships ( id, user_id, profiles!set_memberships_user_id_fkey ( display_name, avatar_url ) )")
      .eq("group_id", groupId)
      .eq("status", "active")
      .limit(1000),
    canManage
      ? supabase
          .from("set_memberships")
          .select("id, profiles!set_memberships_user_id_fkey ( display_name )")
          .eq("set_id", setId)
          .eq("status", "active")
          .limit(5000)
      : Promise.resolve({ data: [] as Array<{ id: string; profiles: unknown }> }),
  ]);

  const members = (rows ?? []).map((r) => {
    const m = first(r.set_memberships) as { id: string; user_id: string; profiles: unknown } | null;
    const p = first(m?.profiles as { display_name: string | null; avatar_url: string | null }) as
      | { display_name: string | null; avatar_url: string | null } | null;
    return {
      id: r.id as string,
      membershipId: r.membership_id as string,
      role: r.role as string,
      name: p?.display_name ?? "Member",
      avatar: p?.avatar_url ?? null,
    };
  }).sort((a, b) => groupRoleRank(a.role) - groupRoleRank(b.role) || a.name.localeCompare(b.name));

  const inGroup = new Set(members.map((m) => m.membershipId));
  const amMember = inGroup.has(ws.membershipId);
  const addable = (setMembers ?? [])
    .filter((m) => !inGroup.has(m.id as string))
    .map((m) => ({ id: m.id as string, name: (first(m.profiles) as { display_name: string | null } | null)?.display_name ?? "Member" }))
    .sort((a, b) => a.name.localeCompare(b.name));

  const hadError = Boolean(sp.error);

  async function join() {
    "use server";
    const supabase = await createClient();
    const w = await getWorkspace(setId);
    const { error } = await supabase.from("group_members").upsert(
      { group_id: groupId, membership_id: w.membershipId, role: "member", status: "active" },
      { onConflict: "group_id,membership_id" },
    );
    revalidatePath(`/s/${setId}/community/groups`);
    done(setId, groupId, error?.message, hadError);
  }

  async function leave() {
    "use server";
    const supabase = await createClient();
    const w = await getWorkspace(setId);
    const { error } = await supabase.from("group_members").delete().eq("group_id", groupId).eq("membership_id", w.membershipId);
    if (error) goBack(setId, groupId, error.message);
    revalidatePath(`/s/${setId}/community/groups`);
    // A private group is hidden once you've left it, so go back to the list.
    redirect(`/s/${setId}/community/groups?left=${encodeURIComponent(groupName)}`);
  }

  async function addMember(formData: FormData) {
    "use server";
    const supabase = await createClient();
    const membershipId = String(formData.get("membership_id") ?? "");
    const role = String(formData.get("role") ?? "member");
    if (!membershipId) goBack(setId, groupId, "Choose a member to add.");
    const { error } = await supabase.from("group_members").upsert(
      { group_id: groupId, membership_id: membershipId, role: isGroupRole(role) ? role : "member", status: "active" },
      { onConflict: "group_id,membership_id" },
    );
    done(setId, groupId, error?.message, hadError);
  }

  async function setVisibility(formData: FormData) {
    "use server";
    const supabase = await createClient();
    const next = formData.get("visibility") === "private" ? "private" : "public";
    const { error } = await supabase.from("groups").update({ visibility: next }).eq("id", groupId).eq("set_id", setId);
    revalidatePath(`/s/${setId}/community/groups`);
    done(setId, groupId, error?.message, hadError);
  }

  async function setRole(formData: FormData) {
    "use server";
    const supabase = await createClient();
    const role = String(formData.get("role") ?? "member");
    const { error } = await supabase
      .from("group_members")
      .update({ role: isGroupRole(role) ? role : "member" })
      .eq("id", String(formData.get("row_id") ?? ""))
      .eq("group_id", groupId);
    done(setId, groupId, error?.message, hadError);
  }

  async function removeMember(formData: FormData) {
    "use server";
    const supabase = await createClient();
    const w = await getWorkspace(setId);
    const { error } = await supabase
      .from("group_members")
      .delete()
      .eq("id", String(formData.get("row_id") ?? ""))
      .eq("group_id", groupId)
      .neq("membership_id", w.membershipId);
    done(setId, groupId, error?.message, hadError);
  }

  const dept = first(group.set_departments) as { name: string } | null;

  return (
    <div className="mx-auto max-w-[76rem]">
      <Link href={`/s/${setId}/community/groups`} className="btn btn-quiet btn-sm mb-4">← All groups</Link>
      <PageHeader
        eyebrow={`${ws.set.name} · ${titleCase(group.kind as string)}`}
        title={group.name as string}
        description={(group.description as string) ?? undefined}
        action={
          <div className="flex flex-wrap gap-2">
            {group.channel_id && (amMember || canManage) ? (
              <Link href={`/s/${setId}/chat/${group.channel_id}`} className="btn btn-soft btn-sm">
                <IconHash size={14} /> Open channel
              </Link>
            ) : null}
            {amMember ? (
              <ConfirmSubmit
                action={leave}
                fields={{}}
                label="Leave group"
                confirm={
                  group.visibility === "private"
                    ? `Leave ${group.name}? You'll lose access to this group${group.channel_id ? " and its channel" : ""}. An admin or the chair can add you back.`
                    : `Leave ${group.name}?${group.channel_id ? " You'll also leave its channel." : ""}`
                }
              />
            ) : group.visibility === "public" && !ws.visiting ? (
              <form action={join}><button className="btn btn-primary btn-sm">Join group</button></form>
            ) : null}
          </div>
        }
      />

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <Badge icon="people">{members.length} {members.length === 1 ? "member" : "members"}</Badge>
        {group.visibility === "private" ? <Badge icon="lock">Private</Badge> : <Badge>Open to all members</Badge>}
        {dept ? <Badge tone="plum">{dept.name}</Badge> : null}
      </div>

      {sp.error ? <div className="mb-4"><Alert tone="error">{sp.error}</Alert></div> : null}

      <div className="grid items-start gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card className="self-start lg:row-span-2">
          <SectionHeader title="Members" />
          {members.length ? (
            <ul className="divide-y divide-[var(--color-line)]">
              {members.map((m) => (
                <li key={m.id} className="flex flex-wrap items-center gap-3 py-3">
                  <Avatar name={m.name} src={m.avatar} size={36} />
                  <Link href={`/s/${setId}/people/${m.membershipId}`} className="min-w-0 flex-1 truncate font-medium hover:underline">{m.name}{m.membershipId === ws.membershipId ? " (you)" : ""}</Link>
                  {canManage ? (
                    <>
                      <GroupRoleForm rowId={m.id} name={m.name} role={m.role} action={setRole} />
                      {/* You leave with "Leave group" at the top; Remove is for other people. */}
                      {m.membershipId !== ws.membershipId ? (
                        <ConfirmSubmit action={removeMember} fields={{ row_id: m.id }} label="Remove" confirm={`Remove ${m.name} from this group?`} />
                      ) : null}
                    </>
                  ) : m.role !== "member" ? (
                    <Badge tone="brand">{groupRoleLabel(m.role)}</Badge>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon="people" title="No members yet" description={group.visibility === "public" ? "Be the first to join." : "A group manager can add members."} />
          )}
        </Card>

        {canManage ? (
          <Card>
            <SectionHeader title="Add a member" />
            {addable.length ? (
              <form key={members.length} action={addMember} className="space-y-3">
                <div>
                  <label className="field-label" htmlFor="membership_id">Member</label>
                  <select id="membership_id" name="membership_id" className="field" required defaultValue="">
                    <option value="" disabled>Choose a member</option>
                    {addable.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="field-label" htmlFor="role">Role</label>
                  <select id="role" name="role" className="field" defaultValue="member">
                    {GROUP_ROLE_OPTIONS.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
                  </select>
                  <p className="mt-1.5 text-xs text-[var(--color-subtle)]">
                    Chair, vice chair, coordinator, secretary and group admin also moderate the group&rsquo;s channel. The other roles are titles only.
                  </p>
                </div>
                <SubmitButton pendingLabel="Adding…">Add to group</SubmitButton>
              </form>
            ) : (
              <p className="text-sm text-[var(--color-muted)]">Everyone in the set is already in this group.</p>
            )}
          </Card>
        ) : null}
        {canManage ? (
          <Card className="lg:col-start-2">
            <SectionHeader title="Who can see it" />
            <form key={group.visibility as string} action={setVisibility} className="space-y-2.5">
              <label className="flex cursor-pointer items-start gap-2.5 rounded-[var(--radius-sm)] border border-[var(--color-line)] p-3 text-sm has-[:checked]:border-[var(--color-brand)] has-[:checked]:bg-[var(--color-brand-soft)]">
                <input type="radio" name="visibility" value="public" defaultChecked={group.visibility !== "private"} className="mt-0.5 h-4 w-4 accent-[var(--color-brand)]" />
                <span>
                  <span className="block font-semibold">Open</span>
                  <span className="block text-[var(--color-muted)]">Everyone in the set can see it and join. Its channel is open too.</span>
                </span>
              </label>
              <label className="flex cursor-pointer items-start gap-2.5 rounded-[var(--radius-sm)] border border-[var(--color-line)] p-3 text-sm has-[:checked]:border-[var(--color-brand)] has-[:checked]:bg-[var(--color-brand-soft)]">
                <input type="radio" name="visibility" value="private" defaultChecked={group.visibility === "private"} className="mt-0.5 h-4 w-4 accent-[var(--color-brand)]" />
                <span>
                  <span className="flex items-center gap-1.5 font-semibold"><IconLock size={13} /> Private</span>
                  <span className="block text-[var(--color-muted)]">Only people you add, and set admins, can see it and its channel.</span>
                </span>
              </label>
              <SubmitButton pendingLabel="Saving…">Save</SubmitButton>
            </form>
          </Card>
        ) : null}
      </div>
    </div>
  );
}
