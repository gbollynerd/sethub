import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { can, getWorkspace } from "@/lib/workspace";
import { PageHeader } from "@/components/ui";
import { CandidateManager } from "@/components/elections/candidate-manager";
import { first } from "@/lib/rows";

export const metadata = { title: "Candidates" };
export const dynamic = "force-dynamic";

export default async function CandidatesPage({
  params,
}: {
  params: Promise<{ setId: string; electionId: string }>;
}) {
  const { setId, electionId } = await params;
  const ws = await getWorkspace(setId);
  if (!can(ws, "elections.manage")) redirect(`/s/${setId}/elections/${electionId}`);
  const supabase = await createClient();

  const { data: election } = await supabase
    .from("elections")
    .select("id, title, stage")
    .eq("id", electionId)
    .eq("set_id", setId)
    .maybeSingle();
  if (!election) notFound();

  const [{ data: positions }, { data: memberRows }] = await Promise.all([
    supabase
      .from("election_positions")
      .select(
        `id, title, seats, sort_order,
         election_candidates ( id, manifesto, statement, photo_url, status, created_at,
           set_memberships!election_candidates_membership_id_fkey ( id, profiles!set_memberships_user_id_fkey ( display_name, avatar_url ) ) )`,
      )
      .eq("election_id", electionId)
      .order("sort_order"),
    supabase
      .from("set_memberships")
      .select("id, profiles!set_memberships_user_id_fkey ( display_name, avatar_url )")
      .eq("set_id", setId)
      .eq("status", "active")
      .limit(1000),
  ]);

  const order: Record<string, number> = { pending: 0, approved: 1, rejected: 2 };
  const rows = (positions ?? []).map((p) => ({
    id: p.id as string,
    title: p.title as string,
    seats: p.seats as number,
    candidates: ((p.election_candidates ?? []) as Array<Record<string, unknown>>)
      .map((c) => {
        const sm = first(c.set_memberships as { id: string; profiles: unknown }) as { id: string; profiles: unknown } | null;
        const prof = first(sm?.profiles as { display_name: string | null; avatar_url: string | null }) as
          | { display_name: string | null; avatar_url: string | null }
          | null;
        return {
          id: c.id as string,
          membershipId: sm?.id,
          name: prof?.display_name ?? "Member",
          avatar: (c.photo_url as string | null) ?? prof?.avatar_url ?? null,
          manifesto: (c.manifesto as string | null) ?? (c.statement as string | null),
          status: c.status as string,
        };
      })
      .sort((a, b) => (order[a.status] ?? 3) - (order[b.status] ?? 3)),
  }));

  const members = (memberRows ?? []).map((m) => {
    const p = first(m.profiles as unknown as { display_name: string | null; avatar_url: string | null }) as
      | { display_name: string | null; avatar_url: string | null }
      | null;
    return { id: m.id as string, name: p?.display_name ?? "Member", avatar: p?.avatar_url ?? null };
  });

  return (
    <div className="mx-auto max-w-[76rem]">
      <Link href={`/s/${setId}/elections/${electionId}`} className="btn btn-quiet btn-sm mb-4">← {election.title}</Link>
      <PageHeader
        eyebrow="Election"
        title="Candidates"
        description="Approve or reject nominations, or add candidates directly. Only approved candidates appear on the ballot."
      />
      {rows.length === 0 ? (
        <p className="text-sm text-[var(--color-muted)]">
          This election has no positions yet. <Link href={`/s/${setId}/elections/${electionId}/edit`} className="font-semibold text-[var(--color-brand-dark)]">Add positions</Link> first.
        </p>
      ) : (
        <CandidateManager
          setId={setId}
          positions={rows}
          members={members}
          locked={["voting", "counting", "published", "cancelled"].includes(election.stage as string)}
        />
      )}
    </div>
  );
}
