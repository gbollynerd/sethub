import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { Pagination } from "@/components/pagination";
import { readPaging } from "@/lib/paging";
import { createClient } from "@/lib/supabase/server";
import { can, getWorkspace } from "@/lib/workspace";
import { Badge, EmptyState, PageHeader, StatTile } from "@/components/ui";
import { ConfirmSubmit } from "@/components/forms";
import { MEMBER_REASONS, REPORT_REASONS } from "@/lib/report-reasons";
import { relativeTime, titleCase } from "@/lib/format";

export const metadata = { title: "Moderation" };
export const dynamic = "force-dynamic";

type Report = {
  id: string;
  target_type: string;
  target_id: string;
  reason: string;
  details: string | null;
  status: string;
  resolution: string | null;
  created_at: string;
  handled_at: string | null;
  snapshot: { membership_id: string | null; name: string | null; text: string | null; where: string | null } | null;
};

export default async function ModerationPage({
  params,
  searchParams,
}: {
  params: Promise<{ setId: string }>;
  searchParams: Promise<{ page?: string; view?: string }>;
}) {
  const { setId } = await params;
  const sp = await searchParams;
  const ws = await getWorkspace(setId);
  if (!can(ws, "moderation.reports")) redirect(`/s/${setId}/admin`);

  const supabase = await createClient();
  const pg = readPaging(sp, { allowed: [25], defaultPer: 25 });
  const view = sp.view === "closed" ? "closed" : "open";

  const [{ data: reports, count: reportsTotal }, { count: openCount }, { count: closedCount }] = await Promise.all([
    supabase
      .from("reports")
      .select("id, target_type, target_id, reason, details, status, resolution, created_at, handled_at, snapshot", { count: "exact" })
      .eq("set_id", setId)
      .in("status", view === "open" ? ["open", "reviewing"] : ["actioned", "dismissed"])
      .order("created_at", { ascending: false })
      .range(pg.from, pg.to),
    supabase.from("reports").select("id", { count: "exact", head: true }).eq("set_id", setId).in("status", ["open", "reviewing"]),
    supabase.from("reports").select("id", { count: "exact", head: true }).eq("set_id", setId).in("status", ["actioned", "dismissed"]),
  ]);

  const rows = (reports ?? []) as Report[];

  // Resolve what was reported so moderators can judge it in place.
  const messageIds = rows.filter((r) => r.target_type === "message").map((r) => r.target_id);
  const cardIds = rows.filter((r) => r.target_type === "greeting_card").map((r) => r.target_id);
  const [{ data: messages }, { data: cards }] = await Promise.all([
    messageIds.length
      ? supabase
          .from("messages")
          .select("id, body, created_at, channel_id, membership_id, channels ( name ), set_memberships ( id, profiles!set_memberships_user_id_fkey ( display_name ) )")
          .in("id", messageIds)
      : Promise.resolve({ data: [] as unknown[] }),
    cardIds.length
      ? supabase
          .from("greeting_cards")
          .select("id, message, sender_membership_id, set_memberships!greeting_cards_sender_membership_id_fkey ( id, profiles!set_memberships_user_id_fkey ( display_name ) )")
          .in("id", cardIds)
      : Promise.resolve({ data: [] as unknown[] }),
  ]);

  type Target = { text: string; author: string | null; membershipId: string | null; where: string | null; href: string | null };
  const targets = new Map<string, Target>();
  const one = <T,>(v: T | T[] | null | undefined) => (Array.isArray(v) ? v[0] : v) ?? null;
  for (const m of (messages ?? []) as Array<Record<string, unknown>>) {
    const sm = one(m.set_memberships as { id: string; profiles: unknown }) as { id: string; profiles: unknown } | null;
    const p = one(sm?.profiles as { display_name: string | null }) as { display_name: string | null } | null;
    const ch = one(m.channels as { name: string }) as { name: string } | null;
    targets.set(m.id as string, {
      text: (m.body as string) ?? "",
      author: p?.display_name ?? null,
      membershipId: sm?.id ?? null,
      where: ch ? `#${ch.name}` : null,
      href: `/s/${setId}/chat/${m.channel_id as string}`,
    });
  }
  for (const c of (cards ?? []) as Array<Record<string, unknown>>) {
    const sm = one(c.set_memberships as { id: string; profiles: unknown }) as { id: string; profiles: unknown } | null;
    const p = one(sm?.profiles as { display_name: string | null }) as { display_name: string | null } | null;
    targets.set(c.id as string, { text: (c.message as string) ?? "", author: p?.display_name ?? null, membershipId: sm?.id ?? null, where: "Greeting card", href: null });
  }

  // People, and anything a moderator can't open (private channels, or deleted since):
  // use what was saved when it was reported.
  const members = rows.filter((r) => r.target_type === "member").map((r) => r.target_id);
  const { data: people } = members.length
    ? await supabase.from("set_memberships").select("id, status, joined_at, class_arm, course, profiles!set_memberships_user_id_fkey ( display_name )").in("id", members)
    : { data: [] as Array<Record<string, unknown>> };
  for (const m of (people ?? []) as Array<Record<string, unknown>>) {
    const prof = one(m.profiles as { display_name: string | null }) as { display_name: string | null } | null;
    const facts = [m.class_arm ?? m.course ?? "No class given", `joined ${relativeTime(m.joined_at as string)}`, m.status !== "active" ? titleCase(m.status as string) : null];
    targets.set(m.id as string, { text: facts.filter(Boolean).join(" · "), author: prof?.display_name ?? null, membershipId: m.id as string, where: null, href: `/s/${setId}/people/${m.id as string}` });
  }
  const saved = new Set<string>();
  for (const r of rows) {
    if (targets.has(r.target_id) || !r.snapshot?.text) continue;
    saved.add(r.target_id);
    targets.set(r.target_id, { text: r.snapshot.text, author: r.snapshot.name, membershipId: r.snapshot.membership_id, where: r.snapshot.where, href: null });
  }

  async function resolve(formData: FormData) {
    "use server";
    const supabase = await createClient();
    const workspace = await getWorkspace(setId);
    if (!can(workspace, "moderation.reports")) return;

    const reportId = String(formData.get("report_id") ?? "");
    const action = String(formData.get("action") ?? "");
    const targetType = String(formData.get("target_type") ?? "");
    const targetId = String(formData.get("target_id") ?? "");
    const authorMembership = String(formData.get("author_membership") ?? "");
    if (!reportId || !["dismiss", "remove", "suspend", "remove_member"].includes(action)) return;

    let resolution = "Dismissed — no action needed";
    let targetUser: string | null = null;

    if (action === "remove") {
      if (!can(workspace, "messages.moderate")) return;
      const table = targetType === "greeting_card" ? "greeting_cards" : targetType === "message" ? "messages" : null;
      if (!table) return;
      const { error } = await supabase.from(table).delete().eq("id", targetId);
      if (error) return;
      resolution = "Content removed";
    }

    if (action === "suspend" || action === "remove_member") {
      const removing = action === "remove_member";
      if (!can(workspace, removing ? "members.remove" : "members.suspend") || !authorMembership) return;
      const { data: m } = await supabase.from("set_memberships").select("user_id").eq("id", authorMembership).eq("set_id", setId).maybeSingle();
      if (!m || m.user_id === workspace.userId || m.user_id === workspace.set.owner_id) return;
      const { error } = await supabase.from("set_memberships").update({ status: removing ? "removed" : "suspended" }).eq("id", authorMembership).eq("set_id", setId);
      if (error) return;
      targetUser = m.user_id as string;
      resolution = removing ? "Removed from the set" : "Member suspended";
    }

    await supabase
      .from("reports")
      .update({
        status: action === "dismiss" ? "dismissed" : "actioned",
        handled_by: workspace.userId,
        handled_at: new Date().toISOString(),
        resolution,
      })
      .eq("id", reportId)
      .eq("set_id", setId);

    if (action !== "dismiss") {
      await supabase.from("moderation_actions").insert({
        set_id: setId,
        report_id: reportId,
        target_user: targetUser,
        action: action === "remove" ? "remove_content" : action,
        reason: resolution,
        actor_id: workspace.userId,
      });
    }

    revalidatePath(`/s/${setId}/admin/moderation`);
  }

  // The same reason is worded differently for a person and for a post.
  const reasonLabel = (r: Report) => {
    const [mine, other] = r.target_type === "member" ? [MEMBER_REASONS, REPORT_REASONS] : [REPORT_REASONS, MEMBER_REASONS];
    return [...mine, ...other].find((x) => x.value === r.reason)?.label ?? titleCase(r.reason);
  };

  return (
    <div className="mx-auto max-w-[76rem]">
      <PageHeader
        eyebrow={ws.set.name}
        title="Moderation"
        description="Reports from members about people, messages and cards. Reporters stay anonymous to the people they report."
      />

      <div className="stat-grid mb-6 grid grid-cols-2 gap-3 sm:gap-4">
        <StatTile label="Waiting for review" value={openCount ?? 0} icon="shield" tone={openCount ? "critical" : "positive"} />
        <StatTile label="Handled" value={closedCount ?? 0} icon="check" tone="brand" />
      </div>

      <div className="mb-4 flex gap-2">
        <Link href={`/s/${setId}/admin/moderation`} className={`chip ${view === "open" ? "chip-brand" : ""}`}>Open</Link>
        <Link href={`/s/${setId}/admin/moderation?view=closed`} className={`chip ${view === "closed" ? "chip-brand" : ""}`}>Handled</Link>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          icon="shield"
          title={view === "open" ? "Nothing to review" : "No handled reports yet"}
          description="When someone reports a member, message or card, it lands here."
        />
      ) : (
        <ul className="space-y-3">
          {rows.map((r) => {
            const t = targets.get(r.target_id);
            const person = r.target_type === "member";
            const gone = !t && ["message", "greeting_card"].includes(r.target_type);
            return (
              <li key={r.id} className="card p-4 sm:p-5">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="critical">{reasonLabel(r)}</Badge>
                  <Badge>{titleCase(r.target_type.replace("_", " "))}</Badge>
                  {t?.where ? <span className="text-xs text-[var(--color-subtle)]">{t.where}</span> : null}
                  <span className="ml-auto text-xs text-[var(--color-subtle)]">{relativeTime(r.created_at)}</span>
                </div>

                <blockquote className="mt-3 rounded-[var(--radius-sm)] bg-[var(--color-surface-2)] px-3.5 py-2.5 text-sm italic text-[var(--color-ink-2)]">
                  {gone ? (
                    <span className="italic text-[var(--color-subtle)]">Already deleted.</span>
                  ) : (
                    <>
                      <span className="whitespace-pre-wrap">{t?.text ?? "—"}</span>
                      {t?.author ? (
                        <span className="mt-1.5 block text-xs text-[var(--color-subtle)]">
                          — {t.membershipId ? <Link href={`/s/${setId}/people/${t.membershipId}`} className="font-semibold hover:underline">{t.author}</Link> : t.author}
                        </span>
                      ) : null}
                    </>
                  )}
                </blockquote>

                {saved.has(r.target_id) ? (
                  <p className="mt-1.5 text-xs text-[var(--color-muted)]">Saved when it was reported. It&apos;s since been deleted, or it&apos;s in a private channel you&apos;re not in.</p>
                ) : null}

                {r.details ? (
                  <p className="mt-2 text-sm text-[var(--color-muted)]">
                    <span className="font-medium text-[var(--color-ink-2)]">Reporter&apos;s note:</span> {r.details}
                  </p>
                ) : null}

                {view === "open" ? (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {t?.href ? <Link href={t.href} className="btn btn-ghost btn-sm">{person ? "View profile" : "View in context"}</Link> : null}
                    <ConfirmSubmit
                      action={resolve}
                      fields={{ report_id: r.id, action: "dismiss", target_type: r.target_type, target_id: r.target_id, author_membership: "" }}
                      label="Dismiss"
                      confirm="Dismiss this report? Nothing will be removed."
                    />
                    {!gone && !saved.has(r.target_id) && can(ws, "messages.moderate") && ["message", "greeting_card"].includes(r.target_type) ? (
                      <ConfirmSubmit
                        action={resolve}
                        fields={{ report_id: r.id, action: "remove", target_type: r.target_type, target_id: r.target_id, author_membership: "" }}
                        label="Remove content"
                        tone="critical"
                        confirm="Remove this content for everyone? This can't be undone."
                      />
                    ) : null}
                    {t?.membershipId && can(ws, "members.suspend") ? (
                      <ConfirmSubmit
                        action={resolve}
                        fields={{ report_id: r.id, action: "suspend", target_type: r.target_type, target_id: r.target_id, author_membership: t.membershipId }}
                        label={person ? "Suspend" : "Suspend author"}
                        tone="critical"
                        confirm={`Suspend ${t.author ?? "this member"}? They lose access until an admin restores them.`}
                      />
                    ) : null}
                    {person && t?.membershipId && can(ws, "members.remove") ? (
                      <ConfirmSubmit
                        action={resolve}
                        fields={{ report_id: r.id, action: "remove_member", target_type: r.target_type, target_id: r.target_id, author_membership: t.membershipId }}
                        label="Remove from set"
                        tone="critical"
                        confirm={`Remove ${t.author ?? "this member"} from the set? They lose access and would need approval to come back.`}
                      />
                    ) : null}
                  </div>
                ) : (
                  <p className="mt-2 text-xs text-[var(--color-subtle)]">
                    {r.resolution ?? titleCase(r.status)}
                    {r.handled_at ? ` · ${relativeTime(r.handled_at)}` : ""}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <Pagination path={`/s/${setId}/admin/moderation`} searchParams={sp as Record<string, string | undefined>} page={pg.page} per={pg.per} total={reportsTotal ?? 0} noun="reports" />
    </div>
  );
}
