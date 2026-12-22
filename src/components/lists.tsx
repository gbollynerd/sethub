import Link from "next/link";
import { Badge, EmptyState, PersonLink, Progress } from "@/components/ui";
import { IconGlobe, IconMegaphone } from "@/components/icons";
import { formatDate, formatTime, money, relativeTime } from "@/lib/format";
import { dateParts } from "@/lib/format";
import { CoverLayer } from "@/components/cover/cover-layer";

/** An event with its own header shows it behind the date tile. */
const hasCover = (e: { cover_style?: string | null; cover_url?: string | null }) =>
  Boolean(e.cover_style ? e.cover_style !== "brand" && (e.cover_style !== "photo" || e.cover_url) : e.cover_url);
import { SendDuesRemindersButton } from "@/components/finance/send-dues-reminders-button";
import { AnnouncementActions } from "@/components/community/announcement-actions";

/* Shared list renderers used by both set-level and department-level pages. */

export interface AnnouncementItem {
  id: string;
  title: string;
  summary: string | null;
  body?: string | null;
  priority: string;
  publish_at: string;
  is_pinned: boolean;
  department?: { name: string; color: string | null } | null;
  author?: string | null;
  created_by?: string | null;
  /** Set id, used to link the author's name to their profile. */
}

export function AnnouncementList({
  items,
  emptyHint,
  canManage = false,
  viewerId = null,
  setId,
}: {
  setId?: string;
  items: AnnouncementItem[];
  emptyHint?: string;
  /** Holds announcements.manage for this scope (EXCO / admins). */
  canManage?: boolean;
  /** Authors can always edit their own notices. */
  viewerId?: string | null;
}) {
  if (!items.length) {
    return (
      <EmptyState
        icon="megaphone"
        title="No announcements yet"
        description={emptyHint ?? "Official notices from your executives will appear here."}
      />
    );
  }

  return (
    <ul className="stagger space-y-3">
      {items.map((a) => (
        <li key={a.id} id={a.id} className="card p-5">
          <div className="flex items-start gap-3.5">
            <span
              className={`mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-full ${
                a.priority === "urgent"
                  ? "bg-[var(--color-critical-soft)] text-[var(--color-critical-ink)]"
                  : "bg-[var(--color-brand-soft)] text-[var(--color-brand-dark)]"
              }`}
            >
              <IconMegaphone size={18} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-display text-[1rem] font-semibold leading-snug">{a.title}</h3>
                {a.is_pinned ? <Badge icon="pin">Pinned</Badge> : null}
                {a.priority === "urgent" ? <Badge tone="critical">Urgent</Badge> : null}
                {a.priority === "high" ? <Badge tone="caution">Important</Badge> : null}
                {a.department ? <Badge tone="plum">{a.department.name}</Badge> : null}
              </div>
              {a.summary || a.body ? (
                <p className="mt-2 whitespace-pre-wrap text-[0.93rem] leading-relaxed text-[var(--color-ink-2)]">
                  {a.body ?? a.summary}
                </p>
              ) : null}
              <p className="mt-3 text-xs text-[var(--color-subtle)]">
                {a.author ? (
                  <>
                    <PersonLink href={setId && a.created_by ? `/s/${setId}/people/u/${a.created_by}` : null} className="font-medium text-[var(--color-muted)]">
                      {a.author}
                    </PersonLink>
                    {" · "}
                  </>
                ) : ""}
                {formatDate(a.publish_at)} · {relativeTime(a.publish_at)}
              </p>
              {canManage || (viewerId && a.created_by === viewerId) ? (
                <AnnouncementActions
                  setId={setId}
                  item={{
                    id: a.id,
                    title: a.title,
                    body: a.body ?? null,
                    summary: a.summary,
                    priority: a.priority,
                    is_pinned: a.is_pinned,
                  }}
                />
              ) : null}
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

export interface EventItem {
  id: string;
  title: string;
  description?: string | null;
  starts_at: string;
  ends_at?: string | null;
  all_day?: boolean;
  location_name: string | null;
  is_virtual: boolean;
  category: string;
  going_count: number;
  department?: { name: string } | null;
  cover_style?: string | null;
  cover_url?: string | null;
  cover_position?: unknown;
}

export function EventList({ setId, items }: { setId: string; items: EventItem[] }) {
  if (!items.length) {
    return (
      <EmptyState
        icon="calendar"
        title="Nothing scheduled"
        description="Your set's events will appear here."
      />
    );
  }

  return (
    <ul className="stagger space-y-3">
      {items.map((e) => (
        <li key={e.id}>
          <Link href={`/s/${setId}/events/${e.id}`} className="card card-hover flex flex-wrap items-center gap-4 p-4 sm:p-5">
            <div
              className={`relative grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-[var(--radius-md)] text-center ${hasCover(e) ? "" : "bg-[var(--color-brand-soft)]"}`}
            >
              {hasCover(e) ? (
                <>
                  <CoverLayer style={e.cover_style ?? "photo"} url={e.cover_url} position={e.cover_position} />
                  <span className="absolute inset-0 bg-black/35" aria-hidden="true" />
                </>
              ) : null}
              <span className={`relative font-display leading-none ${hasCover(e) ? "text-white" : "text-[var(--color-brand-deep)]"}`}>
                <span className="block text-[1.35rem] font-semibold">
                  {dateParts(e.starts_at).day}
                </span>
                <span className="mt-1 block text-[0.68rem] font-semibold uppercase tracking-[0.08em]">
                  {dateParts(e.starts_at).month}
                </span>
              </span>
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="truncate font-display text-[1rem] font-semibold">{e.title}</h3>
                <Badge>{e.category.replace(/_/g, " ")}</Badge>
                {e.department ? <Badge tone="plum">{e.department.name}</Badge> : null}
              </div>
              <p className="mt-1 truncate text-sm text-[var(--color-muted)]">
                {e.all_day ? "All day" : formatTime(e.starts_at)}
                {e.location_name ? ` · ${e.location_name}` : ""}
                {e.is_virtual ? " · Online" : ""}
              </p>
              {e.description ? (
                <p className="mt-1.5 line-clamp-1 text-sm text-[var(--color-subtle)]">{e.description}</p>
              ) : null}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {e.is_virtual ? <IconGlobe size={16} className="text-[var(--color-info-ink)]" /> : null}
              <Badge tone="positive" icon="people">{e.going_count} going</Badge>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export interface DuesItem {
  id: string;
  title: string;
  period_label: string | null;
  amount: number;
  currency: string;
  due_date: string | null;
  frequency: string;
  assigned_count: number;
  paid_count: number;
  expected_total: number;
  collected_total: number;
  department?: { name: string } | null;
}

export function DuesList({ setId, items, manage }: { setId: string; items: DuesItem[]; manage?: boolean }) {
  if (!items.length) {
    return (
      <EmptyState
        icon="wallet"
        title="No dues created yet"
        description="Dues and levies set up by your officers will appear here."
      />
    );
  }

  return (
    <ul className="stagger space-y-3">
      {items.map((d) => {
        const expected = Number(d.expected_total);
        const collected = Number(d.collected_total);
        const rate = expected > 0 ? (collected / expected) * 100 : 0;
        const overdue = d.due_date ? new Date(d.due_date) < new Date() && rate < 100 : false;

        return (
          <li key={d.id} className="card p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-display text-[1rem] font-semibold">{d.title}</h3>
                  <Badge>{d.frequency.replace(/_/g, " ")}</Badge>
                  {d.department ? <Badge tone="plum">{d.department.name}</Badge> : null}
                  {overdue ? <Badge tone="critical">Overdue</Badge> : null}
                </div>
                <p className="mt-1 text-sm text-[var(--color-muted)]">
                  {d.period_label ? `${d.period_label} · ` : ""}
                  {money(d.amount, d.currency)} per member
                  {d.due_date ? ` · due ${formatDate(d.due_date)}` : ""}
                </p>
              </div>
              <div className="text-right">
                <p className="tabular font-display text-lg font-semibold">
                  {money(collected, d.currency)}
                </p>
                <p className="text-xs text-[var(--color-subtle)]">of {money(expected, d.currency)}</p>
              </div>
            </div>

            <div className="mt-4">
              <Progress
                value={rate}
                tone={rate >= 90 ? "positive" : rate >= 50 ? "brand" : "caution"}
                label={`${d.paid_count} of ${d.assigned_count} members paid`}
              />
            </div>

            {manage ? (
              <div className="mt-4 flex flex-wrap gap-2 border-t border-[var(--color-line)] pt-4">
                <Link href={`/s/${setId}/finances/dues/${d.id}`} className="btn btn-ghost btn-sm">
                  View ledger
                </Link>
                <SendDuesRemindersButton duesId={d.id} owingCount={Math.max(0, d.assigned_count - d.paid_count)} />
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
