import Link from "next/link";
import { ShareLink } from "@/components/share-link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { can, getWorkspace } from "@/lib/workspace";
import { PageHeader } from "@/components/ui";
import { PollCard } from "@/components/community/poll-card";

export const metadata = { title: "Poll" };
export const dynamic = "force-dynamic";

// One poll: vote, change your vote before it closes, or see the results.
export default async function PollPage({
  params,
}: {
  params: Promise<{ setId: string; pollId: string }>;
}) {
  const { setId, pollId } = await params;
  const ws = await getWorkspace(setId);
  const supabase = await createClient();

  const [{ data: poll }, { data: myVotes }, { data: myExco }] = await Promise.all([
    supabase
      .from("polls")
      .select(
        "id, question, description, kind, max_choices, is_anonymous, show_live_results, audience, status, opens_at, closes_at, vote_count, department_id, created_by, poll_options ( id, label, description, vote_count, sort_order )",
      )
      .eq("id", pollId)
      .eq("set_id", setId)
      .maybeSingle(),
    supabase
      .from("poll_votes")
      .select("option_id")
      .eq("poll_id", pollId)
      .eq("membership_id", ws.membershipId),
    // Is the viewer on the current EXCO? (EXCO-only polls)
    supabase
      .from("exco_appointments")
      .select("id, exco_terms!inner ( is_current )")
      .eq("membership_id", ws.membershipId)
      .eq("status", "accepted")
      .eq("exco_terms.is_current", true)
      .limit(1),
  ]);

  if (!poll) notFound();

  const row = {
    id: poll.id as string,
    question: poll.question as string,
    description: poll.description as string | null,
    kind: poll.kind as string,
    maxChoices: poll.max_choices as number,
    isAnonymous: poll.is_anonymous as boolean,
    showLiveResults: poll.show_live_results as boolean,
    status: poll.status as string,
    closesAt: poll.closes_at as string | null,
    voteCount: poll.vote_count as number,
    audience: (poll.audience as string) ?? "members",
    canVote: poll.audience !== "exco" || (myExco ?? []).length > 0,
    options: ((poll.poll_options ?? []) as Array<{ id: string; label: string; description: string | null; vote_count: number; sort_order: number }>)
      .slice()
      .sort((a, b) => a.sort_order - b.sort_order),
    myChoices: (myVotes ?? []).map((v) => v.option_id as string),
  };

  const closed = row.status !== "open" || (row.closesAt !== null && new Date(row.closesAt) < new Date());
  const canManage = can(ws, "polls.create", poll.department_id as string | null) || poll.created_by === ws.userId;

  return (
    <div className="mx-auto max-w-[76rem]">
      <Link href={`/s/${setId}/community/polls`} className="btn btn-quiet btn-sm mb-4">← All polls</Link>

      <PageHeader
        eyebrow={`${ws.set.name} · Poll`}
        title={closed || ws.visiting ? "Results" : row.myChoices.length ? "Your vote" : "Cast your vote"}
        description={closed ? "This poll has closed." : ws.visiting ? "Members are still voting." : "You can change your vote until the poll closes."}
        action={
          <ShareLink
            path={`/s/${setId}/community/polls/${pollId}`}
            label="Poll"
            title={row.question}
            cta={closed ? "See the results" : "Vote here"}
          />
        }
      />

      <PollCard poll={row} membershipId={ws.membershipId} readOnly={closed || ws.visiting} canManage={canManage} />
    </div>
  );
}
