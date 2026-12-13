"use client";

import { useEffect, useState } from "react";
import { LogoMark } from "@/components/brand";
import { IconBell, IconClose, IconDownload } from "@/components/icons";
import { isIos, isStandalone, notificationsSupported } from "@/lib/pwa";
import { prefLocal } from "@/lib/consent";
import { clearIconBadge, ensurePushSubscription } from "@/lib/push";

type BIPEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

const DISMISS_KEY = "sethub-install-dismissed-at";
const NOTIFY_KEY = "sethub-notify-asked-at";
const WEEK = 7 * 24 * 3600 * 1000;

function recentlyDismissed(key: string) {
  try {
    const at = Number(prefLocal.get(key) ?? 0);
    return Date.now() - at < WEEK;
  } catch {
    return false;
  }
}
function remember(key: string) {
  try {
    prefLocal.set(key, String(Date.now()));
  } catch {
    /* storage can be unavailable */
  }
}

/**
 * Registers the service worker and, on phones, offers to install SetHub as an
 * app. Once installed (or on desktop), gently offers browser notifications.
 * Both prompts can be dismissed for a week.
 */
export function PwaManager() {
  const [installEvt, setInstallEvt] = useState<BIPEvent | null>(null);
  const [showIosHelp, setShowIosHelp] = useState(false);
  const [showInstall, setShowInstall] = useState(false);
  const [showNotify, setShowNotify] = useState(false);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }

    // Each time SetHub opens or comes back to the front: clear the icon badge
    // and quietly renew this device's push subscription (iOS can drop it).
    const onOpen = () => {
      if (document.visibilityState !== "visible") return;
      clearIconBadge();
      void ensurePushSubscription();
    };
    onOpen();
    document.addEventListener("visibilitychange", onOpen);

    const onBip = (e: Event) => {
      e.preventDefault();
      setInstallEvt(e as BIPEvent);
      if (!recentlyDismissed(DISMISS_KEY)) setShowInstall(true);
    };
    window.addEventListener("beforeinstallprompt", onBip);

    const mobile = window.matchMedia("(max-width: 1023px)").matches;
    if (isIos() && !isStandalone() && mobile && !recentlyDismissed(DISMISS_KEY)) setShowInstall(true);

    // Offer notifications after a short delay, never on first paint.
    const t = setTimeout(() => {
      if (
        notificationsSupported() &&
        Notification.permission === "default" &&
        !recentlyDismissed(NOTIFY_KEY) &&
        (isStandalone() || !mobile)
      ) {
        setShowNotify(true);
      }
    }, 6000);

    return () => {
      window.removeEventListener("beforeinstallprompt", onBip);
      document.removeEventListener("visibilitychange", onOpen);
      clearTimeout(t);
    };
  }, []);

  const install = async () => {
    if (installEvt) {
      await installEvt.prompt();
      await installEvt.userChoice.catch(() => undefined);
      setInstallEvt(null);
      setShowInstall(false);
    } else if (isIos()) {
      setShowIosHelp(true);
    }
  };

  const enableNotifications = async () => {
    remember(NOTIFY_KEY);
    setShowNotify(false);
    try {
      if ((await Notification.requestPermission()) === "granted") await ensurePushSubscription();
    } catch {
      /* ignore */
    }
  };

  if (!showInstall && !showNotify) return null;

  return (
    <div className="pwa-toast fixed inset-x-3 z-[45] lg:inset-x-auto lg:right-6 lg:w-[22rem]">
      {showInstall ? (
        <div className="card animate-pop flex items-start gap-3 p-4 shadow-xl">
          <LogoMark size={40} />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">Get the SetHub app</p>
            {showIosHelp ? (
              <ol className="mt-1.5 list-decimal space-y-0.5 pl-4 text-xs leading-relaxed text-[var(--color-muted)]">
                <li>Tap <strong>Share</strong> (the square with an arrow up).</li>
                <li>Scroll and tap <strong>Add to Home Screen</strong>, then <strong>Add</strong>.</li>
                <li>Open SetHub from your Home Screen and turn on notifications.</li>
              </ol>
            ) : (
              <p className="mt-0.5 text-xs text-[var(--color-muted)]">
                One tap from your home screen, with notifications and an unread count on the icon.
              </p>
            )}
            {!showIosHelp ? (
              <button type="button" onClick={install} className="btn btn-primary btn-sm mt-2.5">
                <IconDownload size={14} /> Install
              </button>
            ) : null}
          </div>
          <button
            type="button"
            onClick={() => {
              remember(DISMISS_KEY);
              setShowInstall(false);
            }}
            className="btn btn-quiet btn-icon -mr-1 -mt-1"
            aria-label="Not now"
          >
            <IconClose size={15} />
          </button>
        </div>
      ) : showNotify ? (
        <div className="card animate-pop flex items-start gap-3 p-4 shadow-xl">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[var(--color-brand-soft)] text-[var(--color-brand-dark)]">
            <IconBell size={19} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">Turn on notifications?</p>
            <p className="mt-0.5 text-xs text-[var(--color-muted)]">
              Messages, birthdays, dues and announcements. Quiet hours are respected.
            </p>
            <button type="button" onClick={enableNotifications} className="btn btn-primary btn-sm mt-2.5">
              Turn on
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              remember(NOTIFY_KEY);
              setShowNotify(false);
            }}
            className="btn btn-quiet btn-icon -mr-1 -mt-1"
            aria-label="Not now"
          >
            <IconClose size={15} />
          </button>
        </div>
      ) : null}
    </div>
  );
}
