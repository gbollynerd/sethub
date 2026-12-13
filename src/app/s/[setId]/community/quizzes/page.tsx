import Link from "next/link";
import {
  FeaturedQuizCard,
  QuizCard,
  QuizStandings,
  UpcomingQuizCard,
  type QuizStats,
  type QuizSummary,
  type StandingRow,
} from "@/components/community/quiz-rows";
import { createClient } from "@/lib/supabase/server";
import { can, getWorkspace } from "@/lib/workspace";
import { PageHeader } from "@/components/ui";
import { IconQuiz, IconTrophy } from "@/components/icons";

export const metadata = { title: "Quizzes & trivia" };
export const dynamic = "force-dynamic";

/** Midnight on the 1st of this month, Lagos time. */
function startOfMonthLagos() {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos", year: "numeric", month: "2-digit" }).formatToParts(new Date());
  const y = parts.find((p) => p.type === "year")!.value;
  const m = parts.find((p) => p.type === "month")!.value;
  return `${y}-${m}-01T00:00:00+01:00`;
}

function SectionTitle({ title, hint, id }: { title: string; hint?: string; id?: string }) {
  return (
    <div className="mb-3">
      <h2 id={id} className="font-display text-[1.1rem] font-semibold">{title}</h2>
      {hint ? <p className="mt-0.5 text-sm text-[var(--color-subtle)]">{hint}</p> : null}
    </div>
  );
}

export default async function QuizzesPage({
  params,
  searchParams,
}: {
  params: Promise<{ setId: string }>;
  searchParams: Promise<{ board?: string }>;
}) {
  const { setId } = await params;
  const sp = await searchParams;
  const board: "month" | "all" = sp.board === "all" ? "all" : "month";
  const ws = await getWorkspace(setId);
  const supabase = await createClient();
  const canHost = ws.isOwner || can(ws, "quizzes.create");

  const [{ data: quizzes }, { data: overview }, { data: standings }] = await Promise.all([
    supabase
      .from("quizzes")
      .select("id, title, description, kind, status, cover_url, opens_at, closes_at, prize, time_limit_s, question_time_s, attempts_allowed")
      .eq("set_id", setId)
      .order("created_at", { ascending: false })
      .limit(60),
    supabase.rpc("quiz_overview", { p_set: setId }),
    supabase.rpc("quiz_standings", { p_set: setId, p_since: board === "month" ? startOfMonthLagos() : null }),
  ]);

  const stats = new Map<string, QuizStats>(
    ((overview ?? []) as Array<{ quiz_id: string; players: number; my_best: number | null; my_max: number | null; my_attempts: number }>).map((o) => [
      o.quiz_id,
      { players: o.players, best: o.my_best, max: o.my_max, attempts: o.my_attempts },
    ]),
  );

  const now = Date.now();
  const all = (quizzes ?? []) as QuizSummary[];
  const opened = (q: QuizSummary) => !q.opens_at || Date.parse(q.opens_at) <= now;
  const notClosed = (q: QuizSummary) => !q.closes_at || Date.parse(q.closes_at) > now;
  const live = all.filter((q) => q.status === "open" && opened(q) && notClosed(q));
  const upcoming = all
    .filter((q) => q.status === "scheduled" || (q.status === "open" && !opened(q)))
    .sort((a, b) => Date.parse(a.opens_at ?? "9999") - Date.parse(b.opens_at ?? "9999"));
  const drafts = canHost ? all.filter((q) => q.status === "draft") : [];
  const past = all.filter((q) => !live.includes(q) && !upcoming.includes(q) && q.status !== "draft" && q.status !== "cancelled");

  const href = (id: string) => `/s/${setId}/community/quizzes/${id}`;
  const editHref = (id: string) => (canHost ? `/s/${setId}/community/quizzes/${id}/edit` : null);
  const boardHref = (b: "month" | "all") => `/s/${setId}/community/quizzes${b === "all" ? "?board=all" : ""}`;

  return (
    <div className="mx-auto max-w-[76rem]">
      <PageHeader
        eyebrow={ws.set.name}
        title="Quizzes & trivia"
        description="How much do you remember about your school years? Play, beat your classmates and climb the standings."
        action={
          canHost ? (
            <Link href={`/s/${setId}/community/quizzes/new`} className="btn btn-primary btn-sm">
              <IconQuiz size={15} /> Create a quiz
            </Link>
          ) : undefined
        }
      />

      <div className="grid gap-7 lg:grid-cols-[minmax(0,1fr)_21rem] lg:gap-8">
        <div className="min-w-0 space-y-8">
          <section aria-labelledby="live-now">
            <SectionTitle id="live-now" title="Live now" />
            {live.length ? (
              <ul className="space-y-4">
                {live.map((q) => (
                  <FeaturedQuizCard key={q.id} href={href(q.id)} editHref={editHref(q.id)} quiz={q} stats={stats.get(q.id)} />
                ))}
              </ul>
            ) : (
              <div className="card flex flex-col items-center gap-3 p-6 text-center sm:flex-row sm:text-left">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[var(--color-brand-soft)] text-[var(--color-brand-dark)]">
                  <IconQuiz size={22} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">No quiz is live right now</p>
                  <p className="text-sm text-[var(--color-muted)]">
                    {upcoming.length ? "The next one is coming up below. You'll get a notification when it opens." : "You'll get a notification when the next one opens."}
                  </p>
                </div>
                {canHost ? (
                  <Link href={`/s/${setId}/community/quizzes/new`} className="btn btn-primary btn-sm">Create a quiz</Link>
                ) : null}
              </div>
            )}
          </section>

          {upcoming.length ? (
            <section aria-labelledby="coming-up">
              <SectionTitle id="coming-up" title="Coming up" />
              <ul className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
                {upcoming.map((q) => <UpcomingQuizCard key={q.id} href={href(q.id)} quiz={q} />)}
              </ul>
            </section>
          ) : null}

          {drafts.length ? (
            <section aria-labelledby="your-drafts">
              <SectionTitle id="your-drafts" title="Your drafts" hint="Only hosts can see these. Add questions, then open the quiz to members." />
              <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {drafts.map((q) => <QuizCard key={q.id} href={href(q.id)} editHref={editHref(q.id)} quiz={q} />)}
              </ul>
            </section>
          ) : null}

          {past.length ? (
            <section aria-labelledby="past-quizzes">
              <SectionTitle id="past-quizzes" title="Past quizzes" hint="See the results and where you placed." />
              <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {past.map((q) => <QuizCard key={q.id} href={href(q.id)} editHref={editHref(q.id)} quiz={q} stats={stats.get(q.id)} />)}
              </ul>
            </section>
          ) : null}
        </div>

        <aside aria-labelledby="standings" className="lg:sticky lg:top-24 lg:self-start">
          <div className="card p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 id="standings" className="flex items-center gap-2 font-display text-[1.1rem] font-semibold">
                <IconTrophy size={18} className="text-[var(--color-gold)]" /> Standings
              </h2>
              <nav aria-label="Standings period" className="flex rounded-full bg-[var(--color-surface-2)] p-1 text-xs font-semibold">
                {(["month", "all"] as const).map((b) => (
                  <Link
                    key={b}
                    href={boardHref(b)}
                    scroll={false}
                    aria-current={board === b ? "page" : undefined}
                    className={`rounded-full px-3 py-1.5 transition ${board === b ? "bg-[var(--color-surface)] text-[var(--color-ink)] shadow-sm" : "text-[var(--color-muted)]"}`}
                  >
                    {b === "month" ? "This month" : "All time"}
                  </Link>
                ))}
              </nav>
            </div>
            <p className="mt-1 text-xs text-[var(--color-subtle)]">Your best score on each quiz, added up. Ties go to the faster average time.</p>
            <div className="mt-4">
              <QuizStandings
                rows={(standings ?? []) as StandingRow[]}
                setId={setId}
                meId={ws.membershipId}
                empty={board === "month" ? "No one has played this month yet. Be the first." : "No one has played yet. Be the first."}
              />
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
