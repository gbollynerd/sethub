import Link from "next/link";
import { duration } from "@/components/community/quiz-rows";
import { ShareLink } from "@/components/share-link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { can, getWorkspace } from "@/lib/workspace";
import { Avatar, Badge, Card, EmptyState, PageHeader, SectionHeader } from "@/components/ui";
import { QuizPlayer } from "@/components/community/quiz-player";
import { QuizStatusControl } from "@/components/community/quiz-status-control";
import { IconCheck, IconClock, IconTrophy } from "@/components/icons";
import { formatDate, titleCase } from "@/lib/format";
import { first } from "@/lib/rows";

export const metadata = { title: "Quiz" };
export const dynamic = "force-dynamic";

export default async function QuizPage({
  params,
}: {
  params: Promise<{ setId: string; quizId: string }>;
}) {
  const { setId, quizId } = await params;
  const ws = await getWorkspace(setId);
  const supabase = await createClient();

  const { data: quiz } = await supabase
    .from("quizzes")
    .select(
      "id, title, description, kind, status, time_limit_s, question_time_s, attempts_allowed, shuffle, show_answers, pass_mark, prize, opens_at, closes_at",
    )
    .eq("id", quizId)
    .eq("set_id", setId)
    .maybeSingle();

  if (!quiz) notFound();

  const { data: questions } = await supabase
    .from("quiz_questions")
    .select("id, prompt, kind, points, sort_order, quiz_answers ( id, label, is_correct, sort_order )")
    .eq("quiz_id", quizId)
    .order("sort_order");

  const canManage = can(ws, "quizzes.create");

  const { data: attempts } = await supabase
    .from("quiz_attempts")
    .select("id, score, max_score, duration_s, submitted_at, membership_id, set_memberships ( id, profiles!set_memberships_user_id_fkey ( display_name, avatar_url ) )")
    .eq("quiz_id", quizId)
    .not("submitted_at", "is", null)
    .order("score", { ascending: false })
    .order("duration_s", { ascending: true })
    .limit(200);

  // Best attempt per member, ranked by score then speed.
  const best = new Map<string, { name: string; avatar: string | null; score: number; max: number; secs: number | null }>();
  for (const a of attempts ?? []) {
    const sm = first(a.set_memberships as unknown as { id: string; profiles: unknown }) as { id: string; profiles: unknown } | null;
    const pr = first(sm?.profiles as { display_name: string | null; avatar_url: string | null }) as
      | { display_name: string | null; avatar_url: string | null }
      | null;
    const key = a.membership_id as string;
    if (!best.has(key)) {
      best.set(key, { name: pr?.display_name ?? "Member", avatar: pr?.avatar_url ?? null, score: Number(a.score), max: Number(a.max_score), secs: a.duration_s as number | null });
    }
  }
  const board = Array.from(best.entries()).slice(0, 20);
  const myAttempts = (attempts ?? []).filter((a) => a.membership_id === ws.membershipId).length;
  const isOpen =
    quiz.status === "open" &&
    (!quiz.opens_at || new Date(quiz.opens_at) <= new Date()) &&
    (!quiz.closes_at || new Date(quiz.closes_at) > new Date());

  return (
    <div className="mx-auto max-w-[76rem]">
      <Link href={`/s/${setId}/community/quizzes`} className="btn btn-quiet btn-sm mb-4">← All quizzes</Link>

      <PageHeader
        eyebrow={ws.set.name}
        title={quiz.title}
        description={quiz.description ?? undefined}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={quiz.status === "open" ? "positive" : "default"}>{titleCase(quiz.status)}</Badge>
            <ShareLink
              path={`/s/${setId}/community/quizzes/${quizId}`}
              label={titleCase(quiz.kind)}
              title={quiz.title}
              cta={quiz.status === "open" ? "Play here" : "See the leaderboard"}
            />
            {canManage ? (
              <Link href={`/s/${setId}/community/quizzes/${quizId}/edit`} className="btn btn-ghost btn-sm">
                Edit quiz
              </Link>
            ) : null}
          </div>
        }
      />

      <Card>
        <div className="flex flex-wrap gap-1.5">
          <Badge>{titleCase(quiz.kind)}</Badge>
          <Badge>{myAttempts} of {quiz.attempts_allowed} attempt{quiz.attempts_allowed === 1 ? "" : "s"} used</Badge>
          {quiz.time_limit_s ? <Badge icon="clock">{duration(quiz.time_limit_s)} to finish</Badge> : null}
          {quiz.question_time_s ? <Badge icon="clock">{quiz.question_time_s}s per question</Badge> : null}
          {quiz.pass_mark !== null ? <Badge>Pass mark {quiz.pass_mark}</Badge> : null}
          {quiz.prize ? <Badge tone="caution" icon="trophy">{quiz.prize}</Badge> : null}
        </div>
        <div className="mt-4 flex flex-wrap gap-4 text-sm text-[var(--color-muted)]">
          <span className="flex items-center gap-1.5"><IconClock size={14} /> Opens {quiz.opens_at ? formatDate(quiz.opens_at) : "manually"}</span>
          <span className="flex items-center gap-1.5"><IconClock size={14} /> Closes {quiz.closes_at ? formatDate(quiz.closes_at) : "manually"}</span>
        </div>
      </Card>

      {canManage ? (
        <QuizStatusControl quizId={quizId} status={quiz.status} questionCount={questions?.length ?? 0} />
      ) : null}

      <div className="mt-6">
        {isOpen ? (
          // Stays mounted after the last attempt, so the result stays on screen.
          <QuizPlayer
            quizId={quizId}
            title={quiz.title}
            attemptsUsed={myAttempts}
            attemptsAllowed={quiz.attempts_allowed}
            timeLimitS={quiz.time_limit_s}
            questionTimeS={quiz.question_time_s}
            questionCount={questions?.length ?? 0}
          />
        ) : !canManage ? (
          <div className="card p-5 text-center text-sm text-[var(--color-muted)]">
            {myAttempts >= quiz.attempts_allowed && isOpen
              ? "You've used all your attempts. Check the leaderboard below."
              : quiz.status === "draft"
                ? "This quiz isn't open yet. You'll get a notification when it starts."
                : "This quiz is closed."}
          </div>
        ) : null}
      </div>

      {board.length ? (
        <div className="mt-6">
          <SectionHeader title="Leaderboard" hint={`${board.length} player${board.length === 1 ? "" : "s"} · best score, then fastest time`} />
          <ol className="card divide-y divide-[var(--color-line)] p-0">
            {board.map(([id, b], n) => (
              <li key={id} className="flex items-center gap-3 px-4 py-3">
                <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold ${n === 0 ? "bg-[var(--color-gold)] text-[var(--color-ink)]" : "bg-[var(--color-surface-2)] text-[var(--color-muted)]"}`}>{n + 1}</span>
                <Avatar name={b.name} src={b.avatar} size={30} href={`/s/${setId}/people/${id}`} />
                <Link href={`/s/${setId}/people/${id}`} className="min-w-0 flex-1 truncate text-sm font-medium hover:underline">{b.name}</Link>
                <span className="tabular text-sm font-semibold">{b.score}/{b.max}</span>
                <span className="tabular flex w-14 shrink-0 items-center justify-end gap-1 text-xs text-[var(--color-muted)]" title="Time taken">
                  <IconClock size={12} />
                  {b.secs != null ? `${Math.floor(b.secs / 60)}:${String(b.secs % 60).padStart(2, "0")}` : "–"}
                </span>
              </li>
            ))}
          </ol>
        </div>
      ) : null}

      {canManage ? (
      <div className="mt-6">
        <SectionHeader title="Questions" hint={`${questions?.length ?? 0} total`} />
        {!questions || questions.length === 0 ? (
          <EmptyState icon="quiz" title="No questions yet" description="Add questions from the edit page." />
        ) : (
          <ul className="space-y-3">
            {questions.map((q, i) => {
              const answers = ((q.quiz_answers ?? []) as Array<{ id: string; label: string; is_correct: boolean; sort_order: number }>)
                .slice()
                .sort((a, b) => a.sort_order - b.sort_order);
              return (
                <li key={q.id} className="card p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <p className="font-display text-sm font-semibold">
                      {i + 1}. {q.prompt}
                    </p>
                    <Badge>{q.points} pt{q.points === 1 ? "" : "s"}</Badge>
                  </div>
                  <p className="mt-1 text-xs uppercase tracking-[0.08em] text-[var(--color-subtle)]">{titleCase(q.kind)}</p>
                  {answers.length ? (
                    <ul className="mt-3 space-y-1.5">
                      {answers.map((a) => (
                        <li key={a.id} className="flex items-center gap-2 text-sm">
                          {canManage && a.is_correct ? <IconCheck size={14} className="shrink-0 text-[var(--color-positive-ink)]" /> : <span className="inline-block w-[14px]" />}
                          <span className={canManage && a.is_correct ? "font-medium" : ""}>{a.label}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-2 text-xs text-[var(--color-subtle)]">Free response — graded manually.</p>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      ) : null}
    </div>
  );
}
