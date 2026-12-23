import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { can, getWorkspace } from "@/lib/workspace";
import { Avatar, Badge, Card, EmptyState, PageHeader, SectionHeader } from "@/components/ui";
import { IconEyeOff, IconTrophy } from "@/components/icons";
import { first } from "@/lib/rows";
import { formatDate } from "@/lib/format";
import { excoHistoryVisible, termYears } from "@/lib/set-settings";
import { ExcoManager, type ExcoHolder, type ExcoTerm } from "@/components/admin/exco-manager";

export const metadata = { title: "EXCOs" };
export const dynamic = "force-dynamic";

export default async function ExcoPage({ params }: { params: Promise<{ setId: string }> }) {
  const { setId } = await params;
  const ws = await getWorkspace(setId);
  const supabase = await createClient();

  const canManageTerms = can(ws, "exco.manage_terms");
  const canAssign = can(ws, "exco.assign");
  const canManage = canManageTerms || canAssign;
  const historyVisible = excoHistoryVisible(ws.set.settings);

  // Members only receive past terms the database lets them see (RLS hides them
  // when history is switched off or a term is hidden); managers see everything.
  const [{ data: terms }, { data: appointments }, { data: positions }, { data: memberRows }, { data: roles }, { data: history }] = await Promise.all([
    supabase
      .from("exco_terms")
      .select("id, name, starts_on, ends_on, is_current, is_hidden")
      .eq("set_id", setId)
      .order("starts_on", { ascending: false }),
    supabase
      .from("exco_appointments")
      .select(
        "id, status, term_id, position_id, holder_name, created_at, exco_positions!inner ( name, rank, set_id ), set_memberships ( id, nickname, profiles!set_memberships_user_id_fkey ( display_name, avatar_url ) )",
      )
      .eq("exco_positions.set_id", setId)
      .neq("status", "removed")
      .order("created_at", { ascending: false })
      .limit(500),
    supabase
      .from("exco_positions")
      .select("id, name, rank, seats, default_role_id")
      .eq("set_id", setId)
      .is("archived_at", null)
      .order("rank"),
    canAssign
      ? supabase
          .from("set_memberships")
          .select("id, profiles!set_memberships_user_id_fkey ( display_name, avatar_url )")
          .eq("set_id", setId)
          .eq("status", "active")
          .limit(1000)
      : Promise.resolve({ data: [] as Array<{ id: string; profiles: unknown }> }),
    supabase
      .from("set_roles")
      .select("id, name, is_owner_role")
      .eq("set_id", setId)
      .is("department_id", null)
      .order("rank"),
    supabase
      .from("exco_appointments")
      .select("position_id, exco_positions!inner ( set_id )")
      .eq("exco_positions.set_id", setId),
  ]);

  const historyCount = new Map<string, number>();
  for (const h of history ?? []) {
    historyCount.set(h.position_id as string, (historyCount.get(h.position_id as string) ?? 0) + 1);
  }

  const holders: ExcoHolder[] = (appointments ?? [])
    .map((a) => {
      const pos = first(a.exco_positions) as { name: string; rank: number } | null;
      const sm = first(a.set_memberships) as { id: string; nickname: string | null; profiles: unknown } | null;
      const p = first(sm?.profiles as { display_name: string | null; avatar_url: string | null }) as
        | { display_name: string | null; avatar_url: string | null }
        | null;
      return {
        appointmentId: a.id as string,
        termId: a.term_id as string,
        positionId: a.position_id as string,
        position: pos?.name ?? "Position",
        rank: pos?.rank ?? 999,
        membershipId: sm?.id ?? null,
        name: p?.display_name ?? (a.holder_name as string | null) ?? "Member",
        avatar: p?.avatar_url ?? null,
        status: a.status as string,
      };
    })
    .sort((x, y) => x.rank - y.rank);

  const allTerms: ExcoTerm[] = (terms ?? []).map((t) => ({
    id: t.id as string,
    name: t.name as string,
    starts_on: t.starts_on as string,
    ends_on: (t.ends_on as string | null) ?? null,
    is_current: Boolean(t.is_current),
    is_hidden: Boolean(t.is_hidden),
  }));
  const current = allTerms.find((t) => t.is_current) ?? null;
  const past = allTerms.filter((t) => !t.is_current);
  const visiblePast = canManage ? past : past.filter((t) => historyVisible && !t.is_hidden);
  const currentExco = holders.filter((h) => h.termId === current?.id);

  const memberOptions = (memberRows ?? []).map((m) => {
    const p = first(m.profiles as { display_name: string | null; avatar_url: string | null }) as
      | { display_name: string | null; avatar_url: string | null }
      | null;
    return { id: m.id as string, name: p?.display_name ?? "Member", avatar: p?.avatar_url ?? null };
  });

  const showHistoryCard = canManage || (historyVisible && visiblePast.length > 0);

  return (
    <div className="mx-auto max-w-[76rem]">
      <PageHeader
        eyebrow={ws.set.name}
        title="Executive committee"
        description={canAssign
          ? "Current officers, past administrations and vacant positions. What each officer can do is set under Roles & permissions."
          : "Your set's officers, and the positions they hold."}
        action={
          canAssign ? (
            <Link href={`/s/${setId}/admin/roles`} className="btn btn-ghost btn-sm">Manage permissions</Link>
          ) : undefined
        }
      />

      {current ? (
        <section className="mb-9">
          <SectionHeader title={current.name} hint={current.ends_on ? `In office ${formatDate(current.starts_on, { timeZone: "UTC" })} – ${formatDate(current.ends_on, { timeZone: "UTC" })}` : `In office since ${formatDate(current.starts_on, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}`} />
          {currentExco.length === 0 ? (
            <EmptyState
              icon="trophy"
              title="No EXCO appointed yet"
              description={canManage || can(ws, "elections.create")
                ? "Run an election, or appoint the executive directly if your set works that way."
                : "Your set's officers will appear here once they're elected or appointed."}
              action={
                can(ws, "elections.create") ? (
                  <Link href={`/s/${setId}/elections`} className="btn btn-primary btn-sm">Go to elections</Link>
                ) : undefined
              }
            />
          ) : (
            <div className="stagger grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {currentExco.map((e) => {
                const inner = (
                  <>
                    <Avatar name={e.name} src={e.avatar} size={48} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-display text-[0.96rem] font-semibold">{e.name}</p>
                      <p className="truncate text-sm text-[var(--color-brand-dark)]">{e.position}</p>
                    </div>
                    {e.status !== "accepted" ? <Badge tone="caution">{e.status}</Badge> : null}
                  </>
                );
                return e.membershipId ? (
                  <Link key={e.appointmentId} href={`/s/${setId}/people/${e.membershipId}`} className="card card-hover flex items-center gap-3.5 p-5">
                    {inner}
                  </Link>
                ) : (
                  <div key={e.appointmentId} className="card flex items-center gap-3.5 p-5">{inner}</div>
                );
              })}
            </div>
          )}
        </section>
      ) : canManage ? (
        <section className="mb-9">
          <EmptyState
            icon="trophy"
            title="No current administration"
            description="Create the current term below, then appoint people to each position."
          />
        </section>
      ) : null}

      <div className={`grid gap-6 ${showHistoryCard ? "lg:grid-cols-2" : ""}`}>
        <Card>
          <SectionHeader title="Positions" hint="The offices this set recognises" />
          {positions?.length ? (
            <ul className="space-y-2">
              {positions.map((p) => {
                const filled = currentExco.filter((e) => e.positionId === p.id).length;
                return (
                  <li key={p.id} className="flex items-center justify-between gap-3 rounded-[var(--radius-sm)] border border-[var(--color-line)] px-3.5 py-2.5">
                    <span className="min-w-0 truncate text-sm font-medium">{p.name}</span>
                    <Badge tone={filled >= p.seats ? "positive" : "caution"}>
                      {filled}/{p.seats} filled
                    </Badge>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="py-6 text-center text-sm text-[var(--color-subtle)]">No positions defined.</p>
          )}
        </Card>

        {showHistoryCard ? (
          <Card>
            <SectionHeader
              title="Previous administrations"
              hint={canManage && !historyVisible ? "Hidden from members — only EXCO managers see this" : "The set's leadership history"}
            />
            {visiblePast.length === 0 ? (
              <p className="py-6 text-center text-sm text-[var(--color-subtle)]">
                {canManage ? "No previous terms recorded yet. Add one under Administrations below." : "No previous terms recorded yet."}
              </p>
            ) : (
              <ul className="space-y-4">
                {visiblePast.map((t) => {
                  const members = holders.filter((h) => h.termId === t.id);
                  const muted = canManage && (!historyVisible || t.is_hidden);
                  return (
                    <li key={t.id} className={muted ? "opacity-70" : ""}>
                      <div className="flex flex-wrap items-center gap-2">
                        <IconTrophy size={15} className="text-[var(--color-gold)]" />
                        <p className="font-display text-sm font-semibold">{t.name}</p>
                        <span className="text-xs text-[var(--color-subtle)]">{termYears(t.starts_on, t.ends_on)}</span>
                        {canManage && t.is_hidden ? (
                          <Badge><IconEyeOff size={12} /> Hidden</Badge>
                        ) : null}
                      </div>
                      {members.length ? (
                        <ul className="mt-2 space-y-1 pl-6 text-sm text-[var(--color-muted)]">
                          {members.slice(0, 8).map((m) => (
                            <li key={m.appointmentId} className="truncate">
                              <span className="font-medium text-[var(--color-ink)]">{m.position}</span> —{" "}
                              {m.membershipId ? (
                                <Link href={`/s/${setId}/people/${m.membershipId}`} className="hover:underline">{m.name}</Link>
                              ) : (
                                m.name
                              )}
                            </li>
                          ))}
                          {members.length > 8 ? <li className="text-xs">+ {members.length - 8} more</li> : null}
                        </ul>
                      ) : (
                        <p className="mt-1.5 pl-6 text-xs text-[var(--color-subtle)]">No officers recorded.</p>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        ) : null}
      </div>

      <ExcoManager
        setId={setId}
        terms={allTerms}
        historyVisible={historyVisible}
        positions={(positions ?? []).map((p) => ({
          id: p.id as string,
          name: p.name as string,
          seats: p.seats as number,
          roleId: (p.default_role_id as string | null) ?? null,
          everHeld: (historyCount.get(p.id as string) ?? 0) > 0,
        }))}
        roles={(roles ?? []).filter((r) => !r.is_owner_role).map((r) => ({ id: r.id as string, name: r.name as string }))}
        holders={holders}
        members={memberOptions}
        myMembershipId={ws.membershipId}
        isOwner={ws.isOwner}
        canManageTerms={canManageTerms}
        canAssign={canAssign}
      />
    </div>
  );
}
