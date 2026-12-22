import Link from "next/link";
import { Avatar, Card, SectionHeader } from "@/components/ui";
import { IconTrophy } from "@/components/icons";
import { ordinal } from "@/components/community/quiz-look";
import type { StandingRow } from "@/components/community/quiz-rows";
import { STANDINGS_LIMIT, type QuizBoard } from "@/lib/quiz-board";

const MEDALS = ["bg-[var(--color-gold)]", "bg-[#C9CDD6]", "bg-[#D9A27A]"];

const pts = (n: number) => `${n} ${n === 1 ? "pt" : "pts"}`;

/** One line about where you stand, or an invitation if you haven't played. */
export function standingLine(rows: StandingRow[], meId: string, period: QuizBoard["period"]): string {
  const when = period === "this" ? "this month" : "last month";
  if (!rows.length) return "No one has played this month yet. Be the first.";
  const me = rows.find((r) => r.membership_id === meId);
  if (!me) {
    // The list is capped, so past the cap we can't tell "not played" from "further down".
    if (rows.length >= STANDINGS_LIMIT) return `More than ${STANDINGS_LIMIT - 1} classmates played ${when}.`;
    return `${rows.length} ${rows.length === 1 ? "classmate" : "classmates"} played ${when}. Where would you rank?`;
  }
  if (period === "last") return `You finished ${ordinal(me.rank)} last month. This month is wide open.`;
  const ahead = rows.filter((r) => r.rank < me.rank).at(-1);
  if (!ahead) return "You're in the lead this month.";
  const gap = Math.round((Number(ahead.points) - Number(me.points)) * 100) / 100;
  return gap > 0
    ? `You're ${ordinal(me.rank)}, ${gap} ${gap === 1 ? "point" : "points"} behind ${ordinal(ahead.rank)}.`
    : `You're ${ordinal(me.rank)}, level on points with ${ordinal(ahead.rank)}, who was faster.`;
}

/** Top three in the set's quizzes, where you stand, and one thing to do next. */
export function QuizLeadersCard({ setId, meId, board }: { setId: string; meId: string; board: QuizBoard }) {
  const { rows, period, toPlay } = board;
  if (!rows.length && !toPlay) return null;
  const quizzes = `/s/${setId}/community/quizzes`;

  return (
    <Card>
      <SectionHeader
        title="Quiz leaderboard"
        hint={!rows.length ? undefined : period === "this" ? "This month's top three" : "Last month's top three"}
        href={toPlay ? quizzes : undefined}
        linkLabel="Standings"
      />
      {rows.length ? (
        <ol className="space-y-1">
          {rows.slice(0, 3).map((r, i) => {
            const me = r.membership_id === meId;
            return (
              <li key={r.membership_id}>
                <Link
                  href={`/s/${setId}/people/${r.membership_id}`}
                  className={`-mx-2 flex min-h-11 items-center gap-3 rounded-[var(--radius-sm)] px-2 py-1.5 transition hover:bg-[var(--color-surface-2)] ${me ? "bg-[var(--color-brand-tint)]" : ""}`}
                >
                  <span className={`tabular grid h-6 w-6 shrink-0 place-items-center rounded-full text-[0.7rem] font-semibold text-[var(--color-ink)] ${MEDALS[i]}`}>
                    {r.rank}
                  </span>
                  <Avatar name={r.name} src={r.avatar_url} size={34} />
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold">{me ? "You" : r.name}</span>
                  <span className="tabular shrink-0 text-sm font-semibold text-[var(--color-brand-deep)]">{pts(Number(r.points))}</span>
                </Link>
              </li>
            );
          })}
        </ol>
      ) : null}
      <p className={`flex items-start gap-2 text-sm text-[var(--color-ink-2)] ${rows.length ? "mt-3 border-t border-[var(--color-line)] pt-3" : ""}`}>
        <IconTrophy size={17} className="mt-0.5 shrink-0 text-[var(--color-gold)]" />
        <span>{standingLine(rows, meId, period)}</span>
      </p>
      {toPlay ? (
        <Link href={`${quizzes}/${toPlay.id}`} className="btn btn-primary btn-sm mt-4 w-full" aria-label={`Play now: ${toPlay.title}`}>
          Play now
        </Link>
      ) : (
        <Link href={quizzes} className="btn btn-soft btn-sm mt-4 w-full">See full standings</Link>
      )}
    </Card>
  );
}
