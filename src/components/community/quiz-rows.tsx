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
  prize?: string | null;
  opens_at?: string | null;
  closes_at?: string | null;
}

/** A quiz that's open now, with its Start button. */
export function QuizLiveCard({ href, quiz }: { href: string; quiz: QuizSummary }) {
  return (
      <li className="card p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="break-words font-display text-[1rem] font-semibold">{quiz.title}</h3>
            {quiz.description ? (
              <p className="mt-1 text-sm text-[var(--color-muted)]">{quiz.description}</p>
            ) : null}
          </div>
          <Badge tone="positive">Live</Badge>
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          <Badge>{titleCase(quiz.kind)}</Badge>
          {quiz.time_limit_s ? <Badge icon="clock">{Math.round(quiz.time_limit_s / 60)} min</Badge> : null}
          {quiz.prize ? <Badge tone="caution" icon="trophy">{quiz.prize}</Badge> : null}
          {quiz.closes_at ? <Badge>Closes {relativeTime(quiz.closes_at)}</Badge> : null}
        </div>
        <Link href={href} className="btn btn-primary btn-sm mt-4">
          Start quiz
        </Link>
      </li>
  );
}

/** A scheduled or finished quiz. */
export function QuizPastRow({ quiz }: { quiz: QuizSummary }) {
  return (
      <li className="card flex flex-wrap items-center gap-3 p-4">
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 break-words font-display text-[0.95rem] font-semibold">{quiz.title}</p>
          <p className="text-xs text-[var(--color-subtle)]">
            {quiz.opens_at ? `Opens ${formatDate(quiz.opens_at)}` : "Not scheduled"}
          </p>
        </div>
        <Badge tone={quiz.status === "draft" ? "default" : "info"}>{titleCase(quiz.status)}</Badge>
      </li>
  );
}
