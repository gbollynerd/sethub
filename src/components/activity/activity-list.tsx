import Link from "next/link";
import { Avatar, PersonLink, profileHref } from "@/components/ui";
import { Icon } from "@/components/icons";
import { relativeTime } from "@/lib/format";
import { rowTime } from "@/lib/date-range";
import { activityLook } from "@/components/feed/feed-look";
import { FeedIcon, ViewButton } from "@/components/feed/feed-parts";

export interface ActivityRow {
  id?: number | string;
  verb: string;
  object_label: string | null;
  href: string | null;
  icon: string | null;
  created_at: string;
  actor: string | null;
  actor_id?: string | null;
  avatar_url: string | null;
}

/** One line of activity: who, what, and a link to the thing itself. */
export function ActivityItem({ a, setId, compact = false }: { a: ActivityRow; setId: string; compact?: boolean }) {
  const l = activityLook(a.verb, a.icon);
  const who = profileHref(setId, { userId: a.actor_id });
  return (
    <li className="flex items-start gap-3">
      <span className="relative shrink-0">
        <Avatar name={a.actor} src={a.avatar_url} size={compact ? 32 : 38} href={who} />
        <span
          className="absolute -bottom-1 -right-1 grid h-[1.15rem] w-[1.15rem] place-items-center rounded-full ring-2 ring-[var(--color-surface)]"
          style={{ background: l.bg, color: l.fg }}
          aria-hidden="true"
        >
          <Icon name={l.icon} size={11} />
        </span>
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm leading-snug">
          <PersonLink href={who} className="font-semibold">{a.actor ?? "Someone"}</PersonLink>{" "}
          <span className="text-[var(--color-muted)]">{a.verb}</span>
          {a.object_label ? (
            a.href ? (
              <> <Link href={a.href} className="font-medium hover:underline">{a.object_label}</Link></>
            ) : (
              <span className="font-medium"> {a.object_label}</span>
            )
          ) : null}
        </p>
        <p className="mt-0.5 text-xs text-[var(--color-subtle)]">{relativeTime(a.created_at)}</p>
      </div>
      {a.href && !a.object_label && !compact ? (
        <Link href={a.href} className="btn btn-quiet btn-sm shrink-0">View</Link>
      ) : null}
    </li>
  );
}

/** A full-width row on the Recent activity page, laid out like a notification. */
export function ActivityRowItem({ a, setId }: { a: ActivityRow; setId: string }) {
  const l = activityLook(a.verb, a.icon);
  const who = profileHref(setId, { userId: a.actor_id });
  return (
    <li className="flex items-start gap-3 border-b border-[var(--color-line)] px-4 py-3.5 last:border-0">
      <FeedIcon look={l} />
      <div className="min-w-0 flex-1">
        <p className="text-sm leading-snug">
          <PersonLink href={who} className="font-semibold">{a.actor ?? "Someone"}</PersonLink>{" "}
          <span className="text-[var(--color-muted)]">{a.verb}</span>
          {a.object_label ? (
            a.href ? <> <Link href={a.href} className="font-medium hover:underline">{a.object_label}</Link></> : <span className="font-medium"> {a.object_label}</span>
          ) : null}
        </p>
        <p className="mt-1 text-xs text-[var(--color-subtle)]">{rowTime(a.created_at)}</p>
      </div>
      {a.href ? <ViewButton href={a.href} /> : null}
    </li>
  );
}
