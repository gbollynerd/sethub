import Link from "next/link";
import { Avatar } from "@/components/ui";
import { IconClock, IconPeople, IconTrophy } from "@/components/icons";
import { ClosesIn } from "@/components/community/quiz-live";
import { QuizArt, bestLabel, clock, duration, themeOf, whenShort } from "@/components/community/quiz-look";
import { formatDate } from "@/lib/format";

export { duration } from "@/components/community/quiz-look";

export interface QuizSummary {
  id: string;
  title: string;
  description?: string | null;
  kind: string;
  status: string;
  cover_url?: string | null;
  time_limit_s?: number | null;
  question_time_s?: number | null;
  attempts_allowed?: number | null;
  prize?: string | null;
  opens_at?: string | null;
  closes_at?: string | null;
}

export interface QuizStats {
  players: number;
  best: number | null;
  max: number | null;
  attempts: number;
}

const NO_STATS: QuizStats = { players: 0, best: null, max: null, attempts: 0 };

function Pill({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[0.72rem] font-semibold leading-none ${className}`}>
      {children}
    </span>
  );
}

/** The quiz that's live now: big, colourful, one clear action. */
export function FeaturedQuizCard({
  href,
  editHref,
  quiz,
  stats = NO_STATS,
}: {
  href: string;
  editHref?: string | null;
  quiz: QuizSummary;
  stats?: QuizStats;
}) {
  const t = themeOf(quiz.kind);
  const allowed = quiz.attempts_allowed ?? 1;
  const left = Math.max(0, allowed - stats.attempts);
  const cta = stats.attempts === 0 ? "Play now" : left > 0 ? "Try again" : "See results";
  return (
    <li className="list-none">
      <QuizArt kind={quiz.kind} coverUrl={quiz.cover_url} iconSize={88} className="rounded-[var(--radius-lg)] p-5 shadow-[0_14px_40px_-18px_rgba(27,27,47,0.45)] sm:p-6">
        <div className="flex flex-wrap items-center gap-2">
          <Pill className="bg-white text-[var(--color-deep-ink)]">
            <span className="h-2 w-2 animate-pulse rounded-full bg-[var(--color-positive)]" /> Live
          </Pill>
          <Pill className="bg-black/25">{t.label}</Pill>
          {quiz.closes_at ? (
            <Pill className="bg-black/20"><IconClock size={12} /> <ClosesIn at={quiz.closes_at} /></Pill>
          ) : null}
        </div>

        <Link href={href} className="mt-4 block max-w-[34rem] font-display text-[1.45rem] font-semibold leading-tight sm:text-[1.7rem]">
          {quiz.title}
        </Link>
        {quiz.description ? <p className="mt-1.5 line-clamp-2 max-w-[34rem] text-sm opacity-90">{quiz.description}</p> : null}

        <div className="mt-4 flex flex-wrap gap-2 text-[0.78rem] font-semibold">
          <Pill className="bg-black/25"><IconPeople size={13} /> {stats.players} played</Pill>
          {quiz.time_limit_s ? <Pill className="bg-black/25"><IconClock size={13} /> {duration(quiz.time_limit_s)} to finish</Pill> : null}
          {quiz.prize ? <Pill className="bg-black/25"><IconTrophy size={13} /> {quiz.prize}</Pill> : null}
          <Pill className="bg-black/25">{bestLabel(stats.best, stats.max)}</Pill>
        </div>

        <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:items-center">
          <Link href={href} className="btn h-12 w-full bg-white text-base font-semibold text-[var(--color-deep-ink)] hover:bg-white/90 sm:w-auto sm:px-8">
            {cta}
          </Link>
          {stats.attempts > 0 && left > 0 ? (
            <span className="text-center text-xs opacity-90 sm:text-left">{left} attempt{left === 1 ? "" : "s"} left</span>
          ) : null}
          {editHref ? (
            <Link href={editHref} className="btn btn-sm w-full border border-white/40 bg-transparent text-current hover:bg-white/10 sm:ml-auto sm:w-auto">
              Edit
            </Link>
          ) : null}
        </div>
      </QuizArt>
    </li>
  );
}

/** A scheduled quiz in the "Coming up" strip. */
export function UpcomingQuizCard({ href, quiz }: { href: string; quiz: QuizSummary }) {
  const t = themeOf(quiz.kind);
  return (
    <li className="w-[15.5rem] shrink-0 snap-start sm:w-[17rem]">
      <Link href={href} className="card card-hover block h-full overflow-hidden p-0">
        <QuizArt kind={quiz.kind} coverUrl={quiz.cover_url} iconSize={30} className="h-[4.5rem] px-4 pt-3">
          <Pill className="bg-black/25">{t.label}</Pill>
        </QuizArt>
        <div className="p-4">
          <p className="line-clamp-2 font-display text-[0.98rem] font-semibold leading-snug">{quiz.title}</p>
          <p className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-[var(--color-brand-deep)]">
            <IconClock size={13} /> {quiz.opens_at ? `Opens ${whenShort(quiz.opens_at)}` : "Opening soon"}
          </p>
        </div>
      </Link>
    </li>
  );
}

/** A draft or finished quiz: art, title, where it stands, and how you did. */
export function QuizCard({
  href,
  editHref,
  quiz,
  stats = NO_STATS,
}: {
  href: string;
  editHref?: string | null;
  quiz: QuizSummary;
  stats?: QuizStats;
}) {
  const t = themeOf(quiz.kind);
  const draft = quiz.status === "draft";
  const status =
    draft ? "Draft · only hosts can see this"
    : quiz.status === "scheduled" ? (quiz.opens_at ? `Opens ${whenShort(quiz.opens_at)}` : "Opening soon")
    : quiz.closes_at ? `Ended ${formatDate(quiz.closes_at, { year: undefined })}` : "Ended";
  return (
    <li className="card card-hover relative flex flex-col overflow-hidden p-0">
      <QuizArt kind={quiz.kind} coverUrl={quiz.cover_url} iconSize={34} className={`h-24 px-4 pt-3 ${draft ? "brightness-90 grayscale-[45%]" : ""}`}>
        <Pill className="bg-black/25">{draft ? "Draft" : t.label}</Pill>
      </QuizArt>
      <div className="flex flex-1 flex-col p-4">
        {/* The whole card opens the quiz; Edit sits above this link. */}
        <Link href={href} className="line-clamp-2 font-display text-[0.98rem] font-semibold leading-snug after:absolute after:inset-0 after:content-['']">
          {quiz.title}
        </Link>
        <p className="mt-1 text-xs text-[var(--color-subtle)]">{status}</p>
        <div className="mt-auto flex items-center justify-between gap-2 pt-3 text-xs">
          {draft ? (
            <span className="text-[var(--color-muted)]">Add questions, then open it</span>
          ) : (
            <>
              <span className={`font-semibold ${stats.best == null ? "text-[var(--color-subtle)]" : "text-[var(--color-brand-deep)]"}`}>
                {bestLabel(stats.best, stats.max)}
              </span>
              <span className="flex items-center gap-1 text-[var(--color-muted)]"><IconPeople size={13} /> {stats.players} played</span>
            </>
          )}
          {editHref ? <Link href={editHref} className="btn btn-ghost btn-sm relative z-[1] -my-1">Edit</Link> : null}
        </div>
      </div>
    </li>
  );
}

export interface StandingRow {
  membership_id: string;
  name: string;
  avatar_url: string | null;
  points: number;
  max_points: number;
  quizzes_played: number;
  avg_secs: number | null;
  rank: number;
}

const PODIUM = [
  { place: 2, h: "h-16", ring: "ring-[#C9CDD6]", medal: "bg-[#C9CDD6] text-[var(--color-deep-ink)]" },
  { place: 1, h: "h-24", ring: "ring-[var(--color-gold)]", medal: "bg-[var(--color-gold)] text-[var(--color-deep-ink)]" },
  { place: 3, h: "h-12", ring: "ring-[#D9A27A]", medal: "bg-[#D9A27A] text-[var(--color-deep-ink)]" },
];

/** How many people are listed under the podium before "Show everyone". */
const SHOWN = 6;

/**
 * Top three on a podium, with the next few beside it on wider screens and the
 * rest folded away, so a long list never pushes the page down. Your own place is
 * always visible. Ranked by points, ties by average time.
 */
export function QuizStandings({
  rows,
  setId,
  meId,
  mode = "overall",
  empty = "No one has played yet. Be the first.",
}: {
  rows: StandingRow[];
  setId: string;
  meId?: string | null;
  /** overall: points across quizzes, with quizzes played and average time. quiz: best score and time on one quiz. */
  mode?: "overall" | "quiz";
  empty?: string;
}) {
  if (!rows.length) {
    return (
      <div className="py-8 text-center">
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-[var(--color-brand-soft)] text-[var(--color-brand-dark)]"><IconTrophy size={22} /></span>
        <p className="mt-3 text-sm text-[var(--color-muted)]">{empty}</p>
      </div>
    );
  }
  const top = rows.slice(0, 3);
  const rest = rows.slice(3);
  const sub = (r: StandingRow) =>
    mode === "overall"
      ? [`${r.quizzes_played} quiz${r.quizzes_played === 1 ? "" : "zes"}`, r.avg_secs != null ? `avg ${clock(r.avg_secs)}` : null].filter(Boolean).join(" · ")
      : r.avg_secs != null ? `Time ${clock(r.avg_secs)}` : "";
  const score = (r: StandingRow) => (mode === "overall" ? `${Number(r.points)} pts` : `${Number(r.points)}/${Number(r.max_points)}`);
  const mine = rest.findIndex((r) => r.membership_id === meId);
  const near = rest.slice(0, SHOWN);
  const more = rest.slice(SHOWN);
  const row = (r: StandingRow) => (
    <li key={r.membership_id} className={`flex items-center gap-3 border-b border-[var(--color-line)] py-2.5 ${r.membership_id === meId ? "-mx-2 rounded-[var(--radius-sm)] bg-[var(--color-brand-tint)] px-2" : ""}`}>
      <span className="tabular w-6 shrink-0 text-center text-xs font-semibold text-[var(--color-muted)]">{r.rank}</span>
      <Avatar name={r.name} src={r.avatar_url} size={32} />
      <span className="min-w-0 flex-1">
        <Link href={`/s/${setId}/people/${r.membership_id}`} className="block truncate text-sm font-semibold hover:underline">
          {r.membership_id === meId ? "You" : r.name}
        </Link>
        <span className="block truncate text-xs text-[var(--color-muted)]">{sub(r)}</span>
      </span>
      <span className="tabular shrink-0 text-sm font-semibold text-[var(--color-brand-deep)]">{score(r)}</span>
    </li>
  );
  return (
    <div className={rest.length ? "grid gap-x-10 gap-y-4 lg:grid-cols-[19rem_minmax(0,1fr)] lg:items-start" : "mx-auto max-w-sm"}>
      <ol className="mx-auto grid w-full max-w-sm grid-cols-3 items-end gap-2 px-1 pt-2" aria-label="Top three">
        {PODIUM.map((p) => {
          const r = top[p.place - 1];
          if (!r) return <li key={p.place} aria-hidden="true" />;
          return (
            <li key={p.place} className="flex min-w-0 flex-col items-center text-center">
              <Link href={`/s/${setId}/people/${r.membership_id}`} className="relative">
                <span className={`block rounded-full ring-[3px] ring-offset-2 ring-offset-[var(--color-surface)] ${p.ring}`}>
                  <Avatar name={r.name} src={r.avatar_url} size={p.place === 1 ? 60 : 48} />
                </span>
                <span className={`absolute -bottom-1.5 left-1/2 grid h-6 w-6 -translate-x-1/2 place-items-center rounded-full text-[0.7rem] font-semibold shadow ${p.medal}`}>{r.rank}</span>
              </Link>
              <span className={`mt-3 w-full truncate text-xs font-semibold ${r.membership_id === meId ? "text-[var(--color-brand-deep)]" : ""}`}>
                {r.membership_id === meId ? "You" : r.name.split(" ")[0]}
              </span>
              <span className="tabular text-sm font-semibold">{score(r)}</span>
              {mode === "quiz" && r.avg_secs != null ? <span className="tabular text-[0.68rem] text-[var(--color-subtle)]">{clock(r.avg_secs)}</span> : null}
              <div className={`mt-1.5 w-full rounded-t-[0.8rem] bg-[var(--color-brand-soft)] ${p.h}`} />
            </li>
          );
        })}
      </ol>
      {rest.length ? (
        <div className="min-w-0">
          <ol className="grid gap-x-8 sm:grid-cols-2" aria-label="Everyone else">{near.map(row)}</ol>
          {mine >= SHOWN ? (
            <ol className="mt-2" aria-label="Your place">{row(rest[mine])}</ol>
          ) : null}
          {more.length ? (
            <details className="group mt-3">
              <summary className="btn btn-ghost btn-sm w-full cursor-pointer list-none sm:w-auto [&::-webkit-details-marker]:hidden">
                <span className="group-open:hidden">Show all {rows.length} players</span>
                <span className="hidden group-open:inline">Show fewer</span>
              </summary>
              <ol className="mt-2 grid gap-x-8 sm:grid-cols-2" aria-label="More players">{more.map(row)}</ol>
            </details>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/** Kept for the layout lab: a simple row linking to a quiz. */
export function QuizPastRow({ href, editHref, quiz }: { href: string; editHref?: string | null; quiz: QuizSummary }) {
  return <QuizCard href={href} editHref={editHref} quiz={quiz} />;
}
export function QuizLiveCard({ href, editHref, quiz }: { href: string; editHref?: string | null; quiz: QuizSummary }) {
  return <FeaturedQuizCard href={href} editHref={editHref} quiz={quiz} />;
}
