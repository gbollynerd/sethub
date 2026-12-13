import Link from "next/link";
import { Badge } from "@/components/ui";
import { formatDate, relativeTime, titleCase } from "@/lib/format";

export interface QuizSummary {
  id: string;
  title: string;
  description?: string | null;
  kind: string;
  status: string;
  time_limit_s?: number | null;
  question_time_s?: number | null;
  prize?: string | null;
  opens_at?: string | null;
  closes_at?: string | null;
}

/** "5 min", "1 h 30 min", "45 s". */
export function duration(secs: number) {
  if (secs < 60) return `${secs} s`;
  const m = Math.round(secs / 60);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`;
}

function TimerBadges({ quiz }: { quiz: QuizSummary }) {
  return (
    <>
      {quiz.time_limit_s ? <Badge icon="clock">{duration(quiz.time_limit_s)} to finish</Badge> : null}
      {quiz.question_time_s ? <Badge icon="clock">{quiz.question_time_s} s per question</Badge> : null}
    </>
  );
}

/** A quiz that's open now, with its Start button. */
export function QuizLiveCard({ href, editHref, quiz }: { href: string; editHref?: string | null; quiz: QuizSummary }) {
  return (
    <li className="card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Link href={href} className="break-words font-display text-[1rem] font-semibold hover:underline">{quiz.title}</Link>
          {quiz.description ? (
            <p className="mt-1 text-sm text-[var(--color-muted)]">{quiz.description}</p>
          ) : null}
        </div>
        <Badge tone="positive">Live</Badge>
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">
        <Badge>{titleCase(quiz.kind)}</Badge>
        <TimerBadges quiz={quiz} />
        {quiz.prize ? <Badge tone="caution" icon="trophy">{quiz.prize}</Badge> : null}
        {quiz.closes_at ? <Badge>Closes {relativeTime(quiz.closes_at)}</Badge> : null}
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <Link href={href} className="btn btn-primary btn-sm">Start quiz</Link>
        {editHref ? <Link href={editHref} className="btn btn-ghost btn-sm">Edit</Link> : null}
      </div>
    </li>
  );
}

/** A draft, scheduled or finished quiz: opens the quiz page; hosts can edit. */
export function QuizPastRow({ href, editHref, quiz }: { href: string; editHref?: string | null; quiz: QuizSummary }) {
  const when =
    quiz.status === "draft" ? "Draft · only hosts can see it"
    : quiz.status === "closed" || quiz.status === "published" ? (quiz.closes_at ? `Ended ${formatDate(quiz.closes_at)}` : "Ended · see the leaderboard")
    : quiz.opens_at ? `Opens ${formatDate(quiz.opens_at)}` : "Not scheduled";
  return (
    <li className="card card-hover relative flex flex-wrap items-center gap-3 p-4">
      <div className="min-w-0 flex-1">
        {/* The whole card opens the quiz; the Edit button sits above this link. */}
        <Link href={href} className="line-clamp-2 break-words font-display text-[0.95rem] font-semibold after:absolute after:inset-0 after:content-['']">
          {quiz.title}
        </Link>
        <p className="text-xs text-[var(--color-subtle)]">{when}</p>
      </div>
      <Badge tone={quiz.status === "draft" ? "default" : "info"}>{titleCase(quiz.status)}</Badge>
      {editHref ? <Link href={editHref} className="btn btn-ghost btn-sm relative z-[1]">Edit</Link> : null}
    </li>
  );
}
