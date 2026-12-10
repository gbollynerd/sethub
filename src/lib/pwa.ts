"use client";

/** Helpers for the installable app: browser notifications, quiet hours, badges. */

export interface QuietHours {
  start: string | null; // "22:00:00"
  end: string | null; // "07:00:00"
  timezone?: string | null;
}

export function notificationsSupported() {
  return typeof window !== "undefined" && "Notification" in window && "serviceWorker" in navigator;
}

/** True if "now" (in the member's own time zone) falls inside their quiet hours. */
export function inQuietHours(q: QuietHours | null | undefined, now = new Date()) {
  if (!q?.start || !q?.end) return false;
  let hhmm: string;
  try {
    hhmm = new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone: q.timezone || undefined,
    }).format(now);
  } catch {
    hhmm = now.toTimeString().slice(0, 5);
  }
  const s = q.start.slice(0, 5);
  const e = q.end.slice(0, 5);
  return s <= e ? hhmm >= s && hhmm < e : hhmm >= s || hhmm < e; // window may cross midnight
}

/** Show a system notification through the service worker (works when the tab is in the background). */
export async function showBrowserNotification(n: { title: string; body?: string | null; href?: string | null; tag?: string }) {
  if (!notificationsSupported() || Notification.permission !== "granted") return;
  try {
    const reg = await navigator.serviceWorker.ready;
    await reg.showNotification(n.title, {
      body: n.body ?? "",
      icon: "/icons/icon-192.png",
      badge: "/icons/badge-96.png",
      tag: n.tag,
      data: { href: n.href ?? "/app" },
    });
  } catch {
    /* notifications are best-effort */
  }
}

/** Unread count on the installed app's home-screen icon, where supported. */
export function setAppBadge(count: number) {
  const nav = navigator as Navigator & { setAppBadge?: (n?: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
  try {
    if (count > 0) void nav.setAppBadge?.(count);
    else void nav.clearAppBadge?.();
  } catch {
    /* unsupported */
  }
}

export function isStandalone() {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia?.("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export function isIos() {
  if (typeof navigator === "undefined") return false;
  return /iphone|ipad|ipod/i.test(navigator.userAgent) && !/crios|fxios/i.test(navigator.userAgent);
}
