import Link from "next/link";
import { Avatar, PersonLink, profileHref } from "@/components/ui";
import { Icon } from "@/components/icons";
import { relativeTime } from "@/lib/format";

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

/** Colour and icon for each kind of activity, matched to its meaning. */
function look(a: ActivityRow): { icon: string; bg: string; fg: string } {
  const v = a.verb;
  if (v.includes("birthday")) return { icon: "cake", bg: "#FDE7EF", fg: "#C2418F" };
  if (v.startsWith("joined")) return { icon: "user-plus", bg: "var(--color-positive-soft)", fg: "var(--color-positive-ink)" };
  if (v.startsWith("took office")) return { icon: "exco", bg: "var(--color-plum-soft)", fg: "var(--color-plum-ink)" };
  if (v.includes("announcement")) return { icon: "megaphone", bg: "var(--color-caution-soft)", fg: "var(--color-caution-ink)" };
  if (v.includes("event")) return { icon: "calendar", bg: "var(--color-info-soft)", fg: "var(--color-info-ink)" };
  if (v.includes("poll")) return { icon: "poll", bg: "var(--color-brand-soft)", fg: "var(--color-brand-deep)" };
  if (v.includes("quiz")) return { icon: "quiz", bg: "var(--color-brand-soft)", fg: "var(--color-brand-deep)" };
  if (v.includes("results")) return { icon: "trophy", bg: "#FFF4D6", fg: "#9A6B00" };
  if (v.includes("nominations") || v.includes("voting")) return { icon: "vote", bg: "var(--color-plum-soft)", fg: "var(--color-plum-ink)" };
  if (v.includes("album")) return { icon: "photo", bg: "var(--color-info-soft)", fg: "var(--color-info-ink)" };
  if (v.includes("document")) return { icon: "document", bg: "var(--color-surface-2)", fg: "var(--color-ink-2)" };
  if (v.includes("link")) return { icon: "link", bg: "var(--color-surface-2)", fg: "var(--color-ink-2)" };
  return { icon: a.icon ?? "sparkle", bg: "var(--color-surface-2)", fg: "var(--color-ink-2)" };
}

/** One line of activity: who, what, and a link to the thing itself. */
export function ActivityItem({ a, setId, compact = false }: { a: ActivityRow; setId: string; compact?: boolean }) {
  const l = look(a);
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
