import Link from "next/link";
import { redirect } from "next/navigation";
import { can, getWorkspace } from "@/lib/workspace";
import { Card, PageHeader, SectionHeader } from "@/components/ui";
import { InviteManager } from "@/components/admin/invite-manager";
import { WhatsappInviteList } from "@/components/admin/whatsapp-invite-list";
import { MemberShareSettings } from "@/components/admin/member-share-settings";
import { createClient } from "@/lib/supabase/server";
import { readSettings } from "@/lib/set-settings";
import { IconDepartment, IconLock, IconWhatsapp } from "@/components/icons";

export const metadata = { title: "Invite links" };
export const dynamic = "force-dynamic";

export default async function InvitesPage({ params }: { params: Promise<{ setId: string }> }) {
  const { setId } = await params;
  const ws = await getWorkspace(setId);

  const canInviteSet = can(ws, "members.invite");
  const myDeptAdminships = ws.departments.filter((d) => ws.departmentAdminIds.includes(d.id));

  if (!canInviteSet && myDeptAdminships.length === 0) redirect(`/s/${setId}`);

  const supabase = await createClient();
  const [{ data: setRow }, { data: liveInvites }] = await Promise.all([
    supabase.from("sets").select("settings").eq("id", setId).maybeSingle(),
    canInviteSet
      ? supabase
          .from("invites")
          .select("id, label, code, auto_approve, expires_at, max_uses, use_count")
          .eq("set_id", setId)
          .is("department_id", null)
          .is("revoked_at", null)
          .order("created_at", { ascending: false })
      : Promise.resolve({ data: [] as Array<Record<string, unknown>> }),
  ]);
  const rawSettings = (setRow?.settings ?? {}) as Record<string, unknown>;
  const shareOptions = (liveInvites ?? [])
    .filter((i) => (!i.expires_at || new Date(i.expires_at as string) > new Date()) && (!i.max_uses || (i.use_count as number) < (i.max_uses as number)))
    .map((i) => ({ id: i.id as string, label: (i.label as string | null) ?? (i.code as string | null) ?? "Invite link", autoApprove: Boolean(i.auto_approve) }));

  return (
    <div className="mx-auto max-w-[62rem]">
      <PageHeader
        eyebrow={ws.set.name}
        title="Invite links"
        description="One link, dropped in the WhatsApp group, is how most sets fill up. Codes and QR work too — useful when you are reading it out at a meeting."
      />

      {canInviteSet ? (
        <Card className="mb-6">
          <SectionHeader
            title={`Invite to ${ws.set.name}`}
            hint="New members land in the set-wide space and can pick a department afterwards"
          />
          <InviteManager setId={setId} scopeLabel={`${ws.set.institution.name} — ${ws.set.name}`} />
        </Card>
      ) : null}

      {canInviteSet ? (
        <Card className="mb-6">
          <SectionHeader
            title="Link members can share"
            hint="Give everyone — not just admins — a link to send to classmates"
          />
          <MemberShareSettings
            setId={setId}
            rawSettings={rawSettings}
            initial={readSettings(rawSettings).memberInvites}
            invites={shareOptions}
            canEdit={can(ws, "settings.manage") || ws.isOwner}
          />
        </Card>
      ) : null}

      {canInviteSet ? (
        <Card className="mb-6">
          <SectionHeader
            title="Bring your WhatsApp group across"
            hint="Pin the invite link in the group, then message the stragglers personally — it converts far better"
          />
          <ol className="mb-5 grid gap-3 text-sm leading-relaxed text-[var(--color-muted)] sm:grid-cols-3">
            <li className="rounded-[var(--radius-sm)] bg-[var(--color-surface-2)] p-3.5">
              <strong className="block text-[var(--color-ink)]">1 · Post and pin</strong>
              Use the WhatsApp button on your link above, pin that message, and paste the link into the group description.
            </li>
            <li className="rounded-[var(--radius-sm)] bg-[var(--color-surface-2)] p-3.5">
              <strong className="block text-[var(--color-ink)]">2 · Ask EXCO to go first</strong>
              When the President and Treasurer are visibly on SetHub, everyone else follows. Post dues and the next event only here.
            </li>
            <li className="rounded-[var(--radius-sm)] bg-[var(--color-surface-2)] p-3.5">
              <strong className="block text-[var(--color-ink)]">3 · Message people one by one</strong>
              Open group info → copy numbers → paste below. Each row sends a personal note with the link.
            </li>
          </ol>
          <WhatsappInviteList setId={setId} setName={`${ws.set.institution.short_name ?? ws.set.institution.name} ${ws.set.name}`} />
        </Card>
      ) : null}

      {myDeptAdminships.length ? (
        <div className="space-y-5">
          <div className="flex items-center gap-2.5">
            <IconDepartment size={19} className="text-[var(--color-brand)]" />
            <h2 className="t-h3">Department invites you can issue</h2>
          </div>
          {myDeptAdminships.map((d) => (
            <Card key={d.id}>
              <SectionHeader
                title={d.name}
                hint="Recipients join the set and this department in one step"
                href={`/s/${setId}/departments/${d.id}`}
                linkLabel="Open department"
              />
              <InviteManager setId={setId} departmentId={d.id} scopeLabel={d.name} />
            </Card>
          ))}
        </div>
      ) : null}

      <Card className="mt-6 !bg-[var(--color-surface-2)]">
        <SectionHeader title="How invites behave" />
        <ul className="space-y-3 text-sm leading-relaxed text-[var(--color-muted)]">
          <li className="flex gap-3">
            <IconWhatsapp size={17} className="mt-0.5 shrink-0 text-[var(--color-positive-ink)]" />
            <span>
              <strong className="text-[var(--color-ink)]">Share anywhere.</strong> The WhatsApp button
              opens a pre-written message. The QR code is handy for a printed reunion flyer.
            </span>
          </li>
          <li className="flex gap-3">
            <IconLock size={17} className="mt-0.5 shrink-0 text-[var(--color-brand)]" />
            <span>
              <strong className="text-[var(--color-ink)]">Auto-approve or review.</strong> Turn
              auto-approve off and every arrival still needs an administrator to say yes.
            </span>
          </li>
          <li className="flex gap-3">
            <IconDepartment size={17} className="mt-0.5 shrink-0 text-[var(--color-plum)]" />
            <span>
              <strong className="text-[var(--color-ink)]">Department admins have their own.</strong>{" "}
              A department administrator can invite straight into their community without needing
              set-wide permission.
            </span>
          </li>
        </ul>
        <Link href={`/s/${setId}/admin/members`} className="btn btn-ghost btn-sm mt-5">
          Review who has joined
        </Link>
      </Card>
    </div>
  );
}
