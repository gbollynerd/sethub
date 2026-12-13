import Link from "next/link";
import { Icon } from "@/components/icons";
import { withParams } from "@/lib/paging";
import type { Look } from "@/components/feed/feed-look";
import type { When } from "@/lib/date-range";

/** The coloured icon at the start of a row. */
export function FeedIcon({ look, children }: { look: Look; children?: React.ReactNode }) {
  return (
    <span className="relative grid h-10 w-10 shrink-0 place-items-center rounded-full" style={{ background: look.bg, color: look.fg }} aria-hidden="true">
      <Icon name={look.icon} size={18} />
      {children}
    </span>
  );
}

/** A thin day divider inside the list card. */
export function DayDivider({ day }: { day: string }) {
  return (
    <li className="border-b border-[var(--color-line)] bg-[var(--color-canvas-2)] px-4 py-1.5 text-[0.7rem] font-semibold uppercase tracking-[0.1em] text-[var(--color-subtle)]">
      {day}
    </li>
  );
}

/** "View" — opens the thing a row is about. */
export function ViewButton({ href }: { href: string }) {
  return (
    <Link href={href} className="btn btn-ghost btn-sm relative z-[1] shrink-0">View</Link>
  );
}

const OPTIONS: Array<{ key: When; label: string }> = [
  { key: "any", label: "Any time" },
  { key: "today", label: "Today" },
  { key: "7d", label: "Last 7 days" },
  { key: "30d", label: "Last 30 days" },
  { key: "custom", label: "Custom dates" },
];

/**
 * Any time / Today / Last 7 days / Last 30 days / Custom dates. Plain links
 * and a GET form, so it keeps the page's other filters and works without JS.
 */
export function DateFilter({
  path,
  sp,
  when,
  fromDay,
  toDay,
  today,
}: {
  path: string;
  sp: Record<string, string | undefined>;
  when: When;
  fromDay?: string;
  toDay?: string;
  today: string;
}) {
  const keep = Object.entries(sp).filter(([k, v]) => v && !["when", "from", "to", "page"].includes(k));
  return (
    <div className="min-w-0">
      <nav aria-label="Date" className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
        {OPTIONS.map((o) => (
          <Link
            key={o.key}
            href={withParams(path, sp, { when: o.key === "any" ? null : o.key, from: null, to: null, page: null })}
            scroll={false}
            aria-current={when === o.key ? "page" : undefined}
            className={`chip shrink-0 whitespace-nowrap transition ${when === o.key ? "chip-brand" : "hover:border-[var(--color-ink)]"}`}
          >
            {o.label}
          </Link>
        ))}
      </nav>
      {when === "custom" ? (
        <form method="get" action={path} className="mt-3 flex flex-wrap items-end gap-2">
          {keep.map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
          <input type="hidden" name="when" value="custom" />
          <label className="min-w-[9rem] flex-1 sm:flex-none">
            <span className="field-label">From</span>
            <input type="date" name="from" defaultValue={fromDay ?? ""} max={today} className="field" />
          </label>
          <label className="min-w-[9rem] flex-1 sm:flex-none">
            <span className="field-label">To</span>
            <input type="date" name="to" defaultValue={toDay ?? ""} max={today} className="field" />
          </label>
          <button type="submit" className="btn btn-primary btn-sm h-11">Apply</button>
        </form>
      ) : null}
    </div>
  );
}
