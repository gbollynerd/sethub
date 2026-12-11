import Link from "next/link";
import { Badge } from "@/components/ui";
import { IconChevron, IconPoll } from "@/components/icons";
import { countdown, formatDate, num } from "@/lib/format";

/** One poll in the polls list. On phones the badges sit under the question. */
export function PollRow({
  href,
  question,
  voteCount,
  isOpen,
  notYet,
  opensAt,
  closesAt,
  department,
  voted,
  excoOnly,
}: {
  href: string;
  question: string;
  voteCount: number;
  isOpen: boolean;
  notYet: boolean;
  opensAt: string;
  closesAt: string | null;
  department: string | null;
  voted: boolean;
  excoOnly: boolean;
}) {
  return (
    <li>
      <Link href={href} className="group flex items-center gap-3 px-4 py-4 sm:gap-4 sm:px-5 transition-colors hover:bg-[var(--color-canvas-2)]">
        <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${isOpen ? "bg-[var(--color-brand-soft)] text-[var(--color-brand-dark)]" : "bg-[var(--color-canvas-2)] text-[var(--color-subtle)]"}`}>
          <IconPoll size={19} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold leading-snug group-hover:underline">{question}</span>
          <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--color-subtle)]">
            <span>{num(voteCount)} {voteCount === 1 ? "vote" : "votes"}</span>
            <span aria-hidden="true">·</span>
            <span>
              {isOpen
                ? closesAt ? `Closes ${countdown(closesAt)}` : "No closing date"
                : notYet ? `Opens ${formatDate(opensAt)}`
                : `Closed ${closesAt ? formatDate(closesAt) : ""}`}
            </span>
            {department ? <><span aria-hidden="true">·</span><span>{department}</span></> : null}
          </span>
          {/* On phones the badges sit under the question so it keeps the full width. */}
          <span className="mt-2 flex flex-wrap items-center gap-1.5 sm:hidden">
            {voted ? <Badge tone="positive" icon="check">You voted</Badge> : isOpen ? <Badge tone="brand">Vote now</Badge> : null}
            {excoOnly ? <Badge tone="plum">EXCO only</Badge> : null}
            {isOpen ? null : notYet ? <Badge tone="caution">Scheduled</Badge> : <Badge>Closed</Badge>}
          </span>
        </span>
        <span className="hidden shrink-0 flex-wrap items-center justify-end gap-1.5 sm:flex">
          {voted ? <Badge tone="positive" icon="check">You voted</Badge> : isOpen ? <Badge tone="brand">Vote now</Badge> : null}
          {excoOnly ? <Badge tone="plum">EXCO only</Badge> : null}
          {isOpen ? null : notYet ? <Badge tone="caution">Scheduled</Badge> : <Badge>Closed</Badge>}
        </span>
        <IconChevron size={16} className="shrink-0 text-[var(--color-subtle)] transition-transform group-hover:translate-x-0.5" />
      </Link>
    </li>
  );
}
