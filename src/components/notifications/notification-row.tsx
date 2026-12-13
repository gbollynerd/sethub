"use client";

import Link from "next/link";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Badge } from "@/components/ui";
import { Spinner } from "@/components/forms";
import { IconCheck, IconClose } from "@/components/icons";
import { relativeTime } from "@/lib/format";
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
      router.refresh();
    });

  const archive = () =>
    start(async () => {
      const supabase = createClient();
      await supabase.from("notifications").update({ archived_at: new Date().toISOString() }).eq("id", notification.id);
      router.refresh();
    });

  return (
    <li className={`flex items-start gap-3 border-b border-[var(--color-line)] px-4 py-3.5 last:border-0 ${unread ? "bg-[var(--color-brand-soft)]/30" : ""}`}>
      <FeedIcon look={notificationLook(notification.kind, notification.icon)}>
        {unread ? (
          <span className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full bg-[var(--color-brand-strong)] ring-2 ring-[var(--color-surface)]" />
        ) : null}
      </FeedIcon>
      <Link href={notification.href ?? "#"} className="min-w-0 flex-1" onClick={() => unread && markRead()}>
        <div className="flex flex-wrap items-center gap-2">
          <p className={`text-sm leading-snug ${unread ? "font-semibold" : "font-medium"}`}>{notification.title}</p>
          {notification.priority === "urgent" ? <Badge tone="critical">Urgent</Badge> : null}
          {notification.priority === "high" ? <Badge tone="brand">Important</Badge> : null}
        </div>
        {notification.body ? (
          <p className="mt-0.5 text-sm text-[var(--color-muted)]">{notification.body}</p>
        ) : null}
        <p className="mt-1 text-xs text-[var(--color-subtle)]">
          {unread ? <span className="sr-only">Unread · </span> : null}
          {relativeTime(notification.created_at)}
        </p>
      </Link>
      <div className="flex shrink-0 items-center gap-1">
        {notification.href ? (
          <Link href={notification.href} onClick={() => unread && markRead()} className="btn btn-ghost btn-sm mr-1">
            View
          </Link>
        ) : null}
        {pending ? (
          <Spinner />
        ) : (
          <>
            {unread ? (
              <button
                type="button"
                onClick={markRead}
                className="btn btn-quiet btn-icon"
                aria-label="Mark as read"
              >
                <IconCheck size={14} />
              </button>
            ) : null}
            <button
              type="button"
              onClick={archive}
              className="btn btn-quiet btn-icon"
              aria-label="Archive"
            >
              <IconClose size={14} />
            </button>
          </>
        )}
      </div>
    </li>
  );
}
