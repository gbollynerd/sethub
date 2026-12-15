"use client";

import Link from "next/link";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Badge } from "@/components/ui";
import { Spinner } from "@/components/forms";
import { IconCheck, IconClose } from "@/components/icons";
import { rowTime } from "@/lib/date-range";
import { notificationLook } from "@/components/feed/feed-look";
import { FeedIcon } from "@/components/feed/feed-parts";

export interface NotificationItem {
  id: string;
  kind: string;
  title: string;
  body: string | null;
  href: string | null;
  read_at: string | null;
  created_at: string;
  priority: string;
  icon?: string | null;
}

/** One row on the full /notifications page — mark-read and archive both save
 * immediately, matching the per-row live-mutation pattern used throughout
 * (exco-manager.tsx, election-position-editor.tsx, etc.) rather than a form. */
export function NotificationRow({ notification }: { notification: NotificationItem }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const unread = !notification.read_at;

  const markRead = () =>
    start(async () => {
      const supabase = createClient();
      await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("id", notification.id);
      window.dispatchEvent(new Event("sethub:read")); // lowers the home-screen icon badge
      router.refresh();
    });

  const archive = () =>
    start(async () => {
      const supabase = createClient();
      await supabase.from("notifications").update({ archived_at: new Date().toISOString() }).eq("id", notification.id);
      window.dispatchEvent(new Event("sethub:read"));
      router.refresh();
    });

  // Phones: the whole row opens the item, so the text gets the full width;
  // read and archive are small icon buttons in the corner. Wider screens
  // also get a View button.
  const iconBtn =
    "grid h-9 w-9 shrink-0 place-items-center rounded-full text-[var(--color-muted)] transition hover:bg-[var(--color-surface-2)] hover:text-[var(--color-ink)] sm:h-10 sm:w-10 sm:border sm:border-[var(--color-line)]";

  return (
    <li className={`flex items-start gap-3 border-b border-[var(--color-line)] py-3.5 pl-4 pr-2 last:border-0 sm:pr-4 ${unread ? "bg-[var(--color-brand-soft)]/30" : ""}`}>
      <FeedIcon look={notificationLook(notification.kind, notification.icon)}>
        {unread ? (
          <span className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full bg-[var(--color-brand-strong)] ring-2 ring-[var(--color-surface)]" />
        ) : null}
      </FeedIcon>
      <Link href={notification.href ?? "#"} className="min-w-0 flex-1 pt-0.5" onClick={() => unread && markRead()}>
        <p className={`line-clamp-2 text-sm leading-snug [overflow-wrap:anywhere] ${unread ? "font-semibold" : "font-medium"}`}>
          {notification.title}
        </p>
        {notification.priority === "urgent" || notification.priority === "high" ? (
          <div className="mt-1">
            {notification.priority === "urgent" ? <Badge tone="critical">Urgent</Badge> : <Badge tone="brand">Important</Badge>}
          </div>
        ) : null}
        {notification.body ? (
          <p className="mt-0.5 line-clamp-2 text-sm leading-snug text-[var(--color-muted)]">{notification.body}</p>
        ) : null}
        <p className="mt-1 text-xs text-[var(--color-subtle)]">
          {unread ? <span className="sr-only">Unread · </span> : null}
          {rowTime(notification.created_at)}
        </p>
      </Link>
      <div className="flex shrink-0 items-center gap-0.5 sm:gap-1.5">
        {notification.href ? (
          <Link href={notification.href} onClick={() => unread && markRead()} className="btn btn-ghost btn-sm hidden sm:inline-flex">
            View
          </Link>
        ) : null}
        {pending ? (
          <span className="grid h-9 w-9 place-items-center"><Spinner /></span>
        ) : (
          <>
            {unread ? (
              <button type="button" onClick={markRead} className={iconBtn} aria-label="Mark as read" title="Mark as read">
                <IconCheck size={15} />
              </button>
            ) : null}
            <button type="button" onClick={archive} className={iconBtn} aria-label="Archive" title="Archive">
              <IconClose size={15} />
            </button>
          </>
        )}
      </div>
    </li>
  );
}
