import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ShareLink } from "@/components/share-link";
import { createClient } from "@/lib/supabase/server";
import { can, getWorkspace } from "@/lib/workspace";
import { Badge, EmptyState } from "@/components/ui";
import { SubmitButton } from "@/components/forms";
import { QuizPlayer } from "@/components/community/quiz-player";
import { QuizStatusControl } from "@/components/community/quiz-status-control";
import { QuizStandings, type StandingRow } from "@/components/community/quiz-rows";
import { ClosesIn } from "@/components/community/quiz-live";
import { QuizArt, duration, themeOf, whenShort } from "@/components/community/quiz-look";
import { IconCheck, IconChevronDown, IconClock, IconCopy, IconPeople, IconTrophy } from "@/components/icons";
import { ExpandAll } from "@/components/community/expand-all";
import { formatDate, titleCase } from "@/lib/format";
import { first } from "@/lib/rows";

export const metadata = { title: "Quiz" };
export const dynamic = "force-dynamic";

interface StatAnswer { id: string; label: string; is_correct: boolean; picks: number }
interface StatQuestion { id: string; prompt: string; position: number; answered: number; correct: number; answers: StatAnswer[] }

function Pill({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[0.72rem] font-semibold leading-none ${className}`}>{children}</span>;
}

export default async function QuizPage({
  params,
  searchParams,
}: {
  params: Promise<{ setId: string; quizId: string }>;
  searchParams: Promise<{ test?: string }>;
}) {
  const { setId, quizId } = await params;
  const sp = await searchParams;
  const ws = await getWorkspace(setId);
  const supabase = await createClient();

  const { data: quiz } = await supabase
    .from("quizzes")
    .select("id, title, description, kind, status, cover_url, time_limit_s, question_time_s, attempts_allowed, shuffle, show_answers, pass_mark, prize, opens_at, closes_at")
    .eq("id", quizId)
    .eq("set_id", setId)
    .maybeSingle();
  if (!quiz) notFound();

  const canManage = ws.isOwner || can(ws, "quizzes.create");
  const testing = canManage && sp.test === "1";

  const [{ data: questions }, { data: attempts }, statsRes] = await Promise.all([
    supabase
      .from("quiz_questions")
      .select("id, prompt, kind, points, sort_order, quiz_answers ( id, label, is_correct, sort_order )")
      .eq("quiz_id", quizId)
      .order("sort_order"),
    supabase
      .from("quiz_attempts")
      .select("id, score, max_score, duration_s, submitted_at, voided_at, membership_id, set_memberships ( id, profiles!set_memberships_user_id_fkey ( display_name, avatar_url ) )")
      .eq("quiz_id", quizId)
      .not("submitted_at", "is", null)
      .order("score", { ascending: false })
      .order("submitted_at", { ascending: true })
      .limit(1000),
    canManage ? supabase.rpc("quiz_question_stats", { p_quiz: quizId }) : Promise.resolve({ data: null }),
  ]);

  // Each member's best score, timed from the first attempt that reached it (so a
  // replay can't improve a time), ranked by score then speed. Ties share a place.
  // Attempts an organiser set aside count as used but not here.
  const best = new Map<string, NonNullable<typeof attempts>[number]>();
  for (const a of attempts ?? []) {
    if (!a.voided_at && !best.has(a.membership_id as string)) best.set(a.membership_id as string, a);
  }
  const ranked = [...best.values()].sort(
    (a, b) => Number(b.score) - Number(a.score) || Number(a.duration_s ?? Infinity) - Number(b.duration_s ?? Infinity),
  );
  const board: StandingRow[] = [];
  for (const a of ranked) {
    const key = a.membership_id as string;
    const sm = first(a.set_memberships as unknown as { id: string; profiles: unknown }) as { id: string; profiles: unknown } | null;
    const pr = first(sm?.profiles as { display_name: string | null; avatar_url: string | null }) as { display_name: string | null; avatar_url: string | null } | null;
    const prev = board[board.length - 1];
    const score = Number(a.score);
    const secs = (a.duration_s as number | null) ?? null;
    board.push({
      membership_id: key,
      name: pr?.display_name ?? "Member",
      avatar_url: pr?.avatar_url ?? null,
      points: score,
      max_points: Number(a.max_score),
      quizzes_played: 1,
      avg_secs: secs,
      rank: prev && prev.points === score && prev.avg_secs === secs ? prev.rank : board.length + 1,
    });
  }
  const myAttempts = (attempts ?? []).filter((a) => a.membership_id === ws.membershipId).length;
  const { count: running } = await supabase
    .from("quiz_attempts")
    .select("id", { count: "exact", head: true })
    .eq("quiz_id", quizId)
    .eq("membership_id", ws.membershipId)
    .is("submitted_at", null);
  const now = Date.now();
  const isOpen = quiz.status === "open" && (!quiz.opens_at || Date.parse(quiz.opens_at) <= now) && (!quiz.closes_at || Date.parse(quiz.closes_at) > now);
  const upcoming = quiz.status === "scheduled" || (quiz.status === "open" && quiz.opens_at && Date.parse(quiz.opens_at) > now);
  const statusPill =
    isOpen ? { text: "Live", cls: "bg-white text-[var(--color-deep-ink)]", dot: true }
    : quiz.status === "draft" ? { text: "Draft", cls: "bg-black/25", dot: false }
    : upcoming ? { text: quiz.opens_at ? `Opens ${whenShort(quiz.opens_at)}` : "Opening soon", cls: "bg-black/25", dot: false }
    : { text: quiz.closes_at ? `Ended ${formatDate(quiz.closes_at, { year: undefined })}` : "Ended", cls: "bg-black/25", dot: false };
  const t = themeOf(quiz.kind);
  const questionCount = questions?.length ?? 0;
  const stats = ((statsRes?.data ?? []) as StatQuestion[]).filter((s) => s.answered > 0);
  const hardest = [...stats].sort((a, b) => a.correct / a.answered - b.correct / b.answered);

  async function duplicateQuiz() {
    "use server";
    const workspace = await getWorkspace(setId);
    if (!(workspace.isOwner || can(workspace, "quizzes.create"))) redirect(`/s/${setId}/community/quizzes/${quizId}`);
    const db = await createClient();
    const { data: src } = await db.from("quizzes").select("*").eq("id", quizId).eq("set_id", setId).maybeSingle();
    if (!src) redirect(`/s/${setId}/community/quizzes`);
    const { data: copy } = await db
      .from("quizzes")
      .insert({
        set_id: setId,
        department_id: src.department_id,
        event_id: src.event_id,
        title: `Copy of ${src.title}`.slice(0, 200),
        description: src.description,
        cover_url: src.cover_url,
        kind: src.kind,
        time_limit_s: src.time_limit_s,
        question_time_s: src.question_time_s,
        attempts_allowed: src.attempts_allowed,
        shuffle: src.shuffle,
        show_answers: src.show_answers,
        pass_mark: src.pass_mark,
        prize: src.prize,
        status: "draft",
        created_by: workspace.userId,
      })
      .select("id")
      .single();
    if (!copy) redirect(`/s/${setId}/community/quizzes/${quizId}`);
    const { data: qs } = await db
      .from("quiz_questions")
      .select("prompt, kind, points, sort_order, image_url, quiz_answers ( label, is_correct, sort_order )")
      .eq("quiz_id", quizId)
      .order("sort_order");
    for (const qq of qs ?? []) {
      const { data: nq } = await db
        .from("quiz_questions")
        .insert({ quiz_id: copy.id, prompt: qq.prompt, kind: qq.kind, points: qq.points, sort_order: qq.sort_order, image_url: qq.image_url })
        .select("id")
        .single();
      const answers = ((qq.quiz_answers ?? []) as Array<{ label: string; is_correct: boolean; sort_order: number }>).map((a) => ({ ...a, question_id: nq?.id }));
      if (nq && answers.length) await db.from("quiz_answers").insert(answers);
    }
    redirect(`/s/${setId}/community/quizzes/${copy.id}/edit`);
  }

  const base = `/s/${setId}/community/quizzes/${quizId}`;

  return (
    <div className="mx-auto max-w-[76rem]">
      <Link href={`/s/${setId}/community/quizzes`} className="btn btn-quiet btn-sm mb-3">← Quizzes &amp; trivia</Link>

      <QuizArt kind={quiz.kind} coverUrl={quiz.cover_url} iconSize={96} className="rounded-[var(--radius-lg)] p-5 sm:p-7">
        <div className="flex flex-wrap items-center gap-2">
          <Pill className={statusPill.cls}>
            {statusPill.dot ? <span className="h-2 w-2 animate-pulse rounded-full bg-[var(--color-positive)]" /> : null}
            {statusPill.text}
          </Pill>
          <Pill className="bg-black/25">{t.label}</Pill>
          {isOpen && quiz.closes_at ? <Pill className="bg-black/20"><IconClock size={12} /> <ClosesIn at={quiz.closes_at} /></Pill> : null}
        </div>
        <h1 className="mt-4 max-w-[40rem] font-display text-[1.6rem] font-semibold leading-tight sm:text-[2rem]">{quiz.title}</h1>
        {quiz.description ? <p className="mt-2 max-w-[40rem] text-sm opacity-90 sm:text-base">{quiz.description}</p> : null}
        <div className="mt-4 flex flex-wrap gap-2">
          <Pill className="bg-black/25">{questionCount} question{questionCount === 1 ? "" : "s"}</Pill>
          {quiz.time_limit_s ? <Pill className="bg-black/25"><IconClock size={12} /> {duration(quiz.time_limit_s)} to finish</Pill> : null}
          {quiz.question_time_s ? <Pill className="bg-black/25"><IconClock size={12} /> {quiz.question_time_s}s per question</Pill> : null}
          <Pill className="bg-black/25">{myAttempts} of {quiz.attempts_allowed} attempt{quiz.attempts_allowed === 1 ? "" : "s"} used</Pill>
          <Pill className="bg-black/25"><IconPeople size={12} /> {board.length} played</Pill>
          {quiz.pass_mark != null ? <Pill className="bg-black/25">Pass mark {quiz.pass_mark}</Pill> : null}
          {quiz.prize ? <Pill className="bg-black/25"><IconTrophy size={12} /> {quiz.prize}</Pill> : null}
        </div>
      </QuizArt>

      {canManage ? (
        <section aria-label="Host tools" className="card mt-4 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs font-semibold uppercase tracking-[0.1em] text-[var(--color-subtle)]">Host tools</p>
            <div className="-mt-4"><QuizStatusControl quizId={quizId} status={quiz.status} questionCount={questionCount} /></div>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
            <Link href={`${base}/edit`} className="btn btn-ghost btn-sm">Edit</Link>
            <Link href={testing ? base : `${base}?test=1`} className="btn btn-ghost btn-sm" scroll={false}>
              {testing ? "Stop the test" : "Play as a test"}
            </Link>
            <form action={duplicateQuiz} className="contents">
              <SubmitButton className="btn btn-ghost btn-sm" pendingLabel="Duplicating…"><IconCopy size={14} /> Duplicate</SubmitButton>
            </form>
            {/* Phones: Edit | Play, Duplicate | Copy link, then WhatsApp across the full width. */}
            <ShareLink
              path={base} label={t.label} title={quiz.title} cta={isOpen ? "Play here" : "See the results"}
              className="contents"
              copyClassName="btn-ghost"
              whatsappClassName="order-last col-span-2 sm:order-none sm:col-span-1"
            />
          </div>
        </section>
      ) : quiz.status !== "draft" && quiz.status !== "cancelled" ? (
        // Members can't create or run quizzes, but they can pass one on.
        <section aria-label="Share this quiz" className="card mt-4 p-4">
          <p className="text-xs font-semibold uppercase tracking-[0.1em] text-[var(--color-subtle)]">Share with classmates</p>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
            <ShareLink
              path={base} label={t.label} title={quiz.title} cta={isOpen ? "Play here" : "See the results"}
              className="contents"
              copyClassName="btn-ghost"
            />
          </div>
        </section>
      ) : null}

      <div className="mt-6 space-y-6">
        <div className="min-w-0">
          {testing ? (
            <QuizPlayer
              key="test"
              preview
              quizId={quizId}
              setId={setId}
              membershipId={ws.membershipId}
              title={quiz.title}
              kind={quiz.kind}
              attemptsUsed={0}
              attemptsAllowed={1}
              timeLimitS={quiz.time_limit_s}
              questionTimeS={quiz.question_time_s}
              questionCount={questionCount}
              showAnswers={quiz.show_answers}
              passMark={quiz.pass_mark}
            />
          ) : isOpen && !ws.visiting ? (
            // Stays mounted after the last attempt, so the result stays on screen.
            <QuizPlayer
              quizId={quizId}
              setId={setId}
              membershipId={ws.membershipId}
              title={quiz.title}
              kind={quiz.kind}
              attemptsUsed={myAttempts}
              inProgress={(running ?? 0) > 0}
              attemptsAllowed={quiz.attempts_allowed}
              timeLimitS={quiz.time_limit_s}
              questionTimeS={quiz.question_time_s}
              questionCount={questionCount}
              showAnswers={quiz.show_answers}
              passMark={quiz.pass_mark}
            />
          ) : (
            <div className="card p-6 text-center">
              <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-[var(--color-surface-2)] text-[var(--color-muted)]"><IconClock size={22} /></span>
              <p className="mt-3 font-semibold">
                {quiz.status === "draft" ? "This quiz is a draft" : upcoming ? "This quiz hasn't opened yet" : isOpen ? "This quiz is open" : "This quiz has ended"}
              </p>
              <p className="mt-1 text-sm text-[var(--color-muted)]">
                {quiz.status === "draft"
                  ? canManage ? "Add questions, try it with Play as a test, then open it to members." : "You'll get a notification when it opens."
                  : upcoming ? "You'll get a notification when it opens." : isOpen ? "Members are playing it now. Use Play as a test to see it." : "See the final leaderboard."}
              </p>
            </div>
          )}
        </div>

        <section aria-labelledby="leaderboard">
          <div className="card p-5 sm:p-6">
            <h2 id="leaderboard" className="flex items-center gap-2 font-display text-[1.1rem] font-semibold">
              <IconTrophy size={18} className="text-[var(--color-gold)]" /> Leaderboard
            </h2>
            <p className="mt-1 text-xs text-[var(--color-subtle)]">Each player&apos;s best score. Ties go to the faster time, and replaying doesn&apos;t improve a time.</p>
            <div className="mt-4">
              <QuizStandings rows={board} setId={setId} meId={ws.membershipId} mode="quiz" empty="No one has played yet. Be the first." />
            </div>
          </div>
        </section>
      </div>

      {canManage && hardest.length ? (
        <section aria-labelledby="question-stats" className="mt-8">
          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0">
              <h2 id="question-stats" className="font-display text-[1.1rem] font-semibold">How players did</h2>
              <p className="mt-0.5 text-sm text-[var(--color-subtle)]">
                Hardest first{isOpen ? ", so far" : ""}. Tap a question to see the answers. Only hosts see this.
              </p>
            </div>
            <ExpandAll target="question-stats-list" />
          </div>
          <ul id="question-stats-list" className="card mt-3 divide-y divide-[var(--color-line)] overflow-hidden p-0">
            {hardest.map((s, n) => {
              const pct = Math.round((s.correct / s.answered) * 100);
              const tone = pct >= 70 ? "var(--color-positive)" : pct >= 40 ? "var(--color-caution)" : "var(--color-critical)";
              return (
                <li key={s.id}>
                  <details className="group" open={n === 0 && pct < 100}>
                    <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 hover:bg-[var(--color-canvas-2)] [&::-webkit-details-marker]:hidden">
                      <span className="grid h-7 min-w-7 shrink-0 place-items-center rounded-full bg-[var(--color-surface-2)] px-1.5 text-xs font-semibold text-[var(--color-muted)]">Q{s.position + 1}</span>
                      <span className="min-w-0 flex-1">
                        <span className="line-clamp-2 text-sm font-semibold leading-snug">{s.prompt}</span>
                        <span className="mt-1.5 flex items-center gap-2">
                          <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--color-surface-2)]">
                            <span className="block h-full rounded-full" style={{ width: `${pct}%`, background: tone }} />
                          </span>
                          <span className="tabular shrink-0 text-xs font-semibold">{pct}% right</span>
                        </span>
                      </span>
                      {n === 0 && pct < 100 ? <span className="hidden sm:inline"><Badge tone="critical">Hardest</Badge></span> : null}
                      <IconChevronDown size={16} className="shrink-0 text-[var(--color-subtle)] transition-transform group-open:rotate-180" />
                    </summary>
                    <div className="px-4 pb-4 pl-14">
                      {s.answers.length ? (
                        <ul className="space-y-1.5">
                          {s.answers.map((a) => {
                            const share = Math.round((a.picks / s.answered) * 100);
                            return (
                              <li key={a.id} className="flex items-center gap-2 text-sm">
                                <span className={`flex min-w-0 flex-1 items-center gap-1.5 ${a.is_correct ? "font-semibold text-[var(--color-positive-ink)]" : "text-[var(--color-muted)]"}`}>
                                  {a.is_correct ? <IconCheck size={13} className="shrink-0" /> : <span className="w-[13px] shrink-0" />}
                                  <span className="min-w-0 break-words">{a.label}</span>
                                </span>
                                <span className="tabular shrink-0 text-right text-xs text-[var(--color-subtle)]">{a.picks} · {share}%</span>
                              </li>
                            );
                          })}
                        </ul>
                      ) : <p className="text-xs text-[var(--color-subtle)]">Typed answers, marked by hand.</p>}
                      <p className="mt-2 text-xs text-[var(--color-subtle)]">{s.answered} answered</p>
                    </div>
                  </details>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {canManage ? (
        <section aria-labelledby="questions" className="mt-8">
          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0">
              <h2 id="questions" className="font-display text-[1.1rem] font-semibold">Questions</h2>
              <p className="mt-0.5 text-sm text-[var(--color-subtle)]">{questionCount} in total · only hosts see the answers</p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {questions && questions.length > 1 ? <ExpandAll target="questions-list" /> : null}
              <Link href={`${base}/edit`} className="btn btn-ghost btn-sm whitespace-nowrap">Edit</Link>
            </div>
          </div>
          {!questions || questions.length === 0 ? (
            <div className="mt-3"><EmptyState icon="quiz" title="No questions yet" description="Add questions from the edit page." /></div>
          ) : (
            <ul id="questions-list" className="card mt-3 divide-y divide-[var(--color-line)] overflow-hidden p-0">
              {questions.map((q, i) => {
                const answers = ((q.quiz_answers ?? []) as Array<{ id: string; label: string; is_correct: boolean; sort_order: number }>)
                  .slice()
                  .sort((a, b) => a.sort_order - b.sort_order);
                const right = answers.filter((a) => a.is_correct).map((a) => a.label).join(", ");
                return (
                  <li key={q.id}>
                    <details className="group">
                      <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 hover:bg-[var(--color-canvas-2)] [&::-webkit-details-marker]:hidden">
                        <span className="grid h-7 min-w-7 shrink-0 place-items-center rounded-full bg-[var(--color-surface-2)] px-1.5 text-xs font-semibold text-[var(--color-muted)]">{i + 1}</span>
                        <span className="min-w-0 flex-1">
                          <span className="line-clamp-2 text-sm font-semibold leading-snug">{q.prompt}</span>
                          <span className="mt-0.5 block truncate text-xs text-[var(--color-muted)]">
                            {right ? <span className="text-[var(--color-positive-ink)]">✓ {right}</span> : titleCase(q.kind)}
                          </span>
                        </span>
                        <span className="tabular shrink-0 text-xs font-semibold text-[var(--color-subtle)]">{q.points} pt{q.points === 1 ? "" : "s"}</span>
                        <IconChevronDown size={16} className="shrink-0 text-[var(--color-subtle)] transition-transform group-open:rotate-180" />
                      </summary>
                      <div className="px-4 pb-4 pl-14">
                        <p className="text-[0.68rem] font-semibold uppercase tracking-[0.08em] text-[var(--color-subtle)]">{titleCase(q.kind)}</p>
                        {answers.length ? (
                          <ul className="mt-2 space-y-1.5">
                            {answers.map((a, n) => (
                              <li key={a.id} className={`flex items-center gap-2 text-sm ${a.is_correct ? "font-semibold text-[var(--color-positive-ink)]" : ""}`}>
                                <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full text-[0.62rem] font-semibold ${a.is_correct ? "bg-[var(--color-positive-fill)] text-white" : "bg-[var(--color-surface-2)] text-[var(--color-muted)]"}`}>
                                  {a.is_correct ? <IconCheck size={11} /> : "ABCDEFGH"[n]}
                                </span>
                                <span className="min-w-0 break-words">{a.label}</span>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="mt-2 text-xs text-[var(--color-subtle)]">Typed answer, marked by hand.</p>
                        )}
                      </div>
                    </details>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ) : null}

    </div>
  );
}
