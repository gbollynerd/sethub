"use client";

import { useEffect, useState } from "react";
import { IconBell, IconCheck, IconDownload } from "@/components/icons";
import { isIos, isStandalone, notificationsSupported, showBrowserNotification } from "@/lib/pwa";
import { ensurePushSubscription } from "@/lib/push";
import { openInstallSheet } from "@/components/pwa/pwa-manager";

/** Per-device notification switch for the settings page. */
export function DeviceNotifications({ note, offNote }: { note?: string; offNote?: string } = {}) {
  const [state, setState] = useState<"unsupported" | "default" | "granted" | "denied" | "loading">("loading");
  const [standalone, setStandalone] = useState(false);
  const [ios, setIos] = useState(false);

  useEffect(() => {
    setStandalone(isStandalone());
    setIos(isIos());
    setState(notificationsSupported() ? (Notification.permission as "default" | "granted" | "denied") : "unsupported");
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    void ensurePushSubscription();
  }, []);

  const enable = async () => {
    try {
      const p = await Notification.requestPermission();
      setState(p as "default" | "granted" | "denied");
      if (p === "granted") {
        await ensurePushSubscription();
        await showBrowserNotification({ title: "Notifications are on", body: "You'll hear from your set here.", href: "/app", tag: "test" });
      }
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-surface-2)] p-4">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[var(--color-brand-soft)] text-[var(--color-brand-dark)]">
          <IconBell size={19} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">Notifications on this device</p>
          <p className="mt-0.5 text-xs leading-relaxed text-[var(--color-muted)]">
            {state === "granted"
              ? note ?? "On. This device gets SetHub notifications even when the app is closed: chat messages, replies, reactions to your messages, dues, events and more. Quiet hours below are respected."
              : state === "denied"
                ? "Blocked in your browser settings. Allow notifications for this site there, then come back."
                : state === "unsupported"
                  ? ios && !standalone
                    ? "On iPhone (iOS 16.4 or later), add SetHub to your Home Screen first: Share → Add to Home Screen. Then open SetHub from the Home Screen and turn notifications on here."
                    : "This browser doesn't support notifications."
                  : offNote ?? "Off. Turn them on to hear about messages, birthdays, dues and announcements."}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {state === "default" ? (
              <button type="button" onClick={enable} className="btn btn-primary btn-sm">
                Turn on notifications
              </button>
            ) : null}
            {state === "granted" ? (
              <>
                <span className="chip chip-brand"><IconCheck size={13} /> Enabled</span>
                <button
                  type="button"
                  onClick={() => showBrowserNotification({ title: "Test from SetHub", body: "This is how notifications will look.", href: "/app", tag: "test" })}
                  className="btn btn-ghost btn-sm"
                >
                  Send a test
                </button>
              </>
            ) : null}
            {!standalone ? (
              <button type="button" onClick={openInstallSheet} className="btn btn-ghost btn-sm">
                <IconDownload size={14} /> Install SetHub
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
