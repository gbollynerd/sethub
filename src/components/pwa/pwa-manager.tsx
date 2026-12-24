"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { LogoMark } from "@/components/brand";
import { IconBell, IconCheck, IconClose, IconCopy, IconDownload } from "@/components/icons";
import { Portal } from "@/components/portal";
import { notificationsSupported } from "@/lib/pwa";
import { prefLocal, prefSession } from "@/lib/consent";
import { clearIconBadge, ensurePushSubscription } from "@/lib/push";
import { createClient } from "@/lib/supabase/client";
import {
  BROWSER_NAMES, IN_APP_NAMES, canInstallHere, detectInstallEnv, openInChromeHref, type InstallEnv,
} from "@/lib/install-env";

type BIPEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

/** Open the install sheet from anywhere: window.dispatchEvent(new Event(OPEN_INSTALL_EVENT)). */
export const OPEN_INSTALL_EVENT = "sethub:install";
export function openInstallSheet() {
  window.dispatchEvent(new Event(OPEN_INSTALL_EVENT));
}

const K = {
  visits: "sethub-visits",
  dismissedAt: "sethub-install-dismissed-at",
  dismissals: "sethub-install-dismissals",
  notifyAt: "sethub-notify-asked-at",
  openedOn: "sethub-standalone-opened-on",
  counted: "sethub-visit-counted",
  shownThisSession: "sethub-install-shown",
};
const WEEK = 7 * 24 * 3600 * 1000;
const MAX_DISMISSALS = 3;

const num = (v: string | null) => Number(v ?? 0) || 0;

/** Best-effort install analytics (who saw the prompt, who installed). */
function track(event: string, env: InstallEnv | null) {
  try {
    void createClient()
      .from("app_install_events")
      .insert({ event, os: env?.os ?? null, browser: env?.browser ?? null, in_app: env?.inApp ?? null })
      .then(() => undefined, () => undefined);
  } catch {
    /* analytics never get in the way */
  }
}

/**
 * Registers the service worker, keeps push and the icon badge fresh, and asks
 * people to install SetHub in the way their browser actually supports:
 *
 * - Inside WhatsApp / Instagram / Facebook…: explain those can't install and
 *   help them open the page in a real browser (Android: one tap into Chrome).
 * - Android & desktop Chrome/Edge: a one-tap Install button (native prompt).
 * - iPhone Safari / Chrome / Edge / Firefox: picture steps for Share → Add to
 *   Home Screen, pointing to where that browser keeps its Share button.
 *
 * It appears by itself only after a meaningful moment (second visit, or right
 * after joining a set), "Not now" hides it for a week, and it stops after three
 * dismissals. "Get the app" in the menus opens it any time.
 * Once installed, it offers notifications with a short explanation first.
 */
export function PwaManager() {
  const [env, setEnv] = useState<InstallEnv | null>(null);
  const [bip, setBip] = useState<BIPEvent | null>(null);
  const [mode, setMode] = useState<"hidden" | "card" | "sheet">("hidden");
  const [notify, setNotify] = useState(false);
  const [copied, setCopied] = useState(false);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    const e = detectInstallEnv();
    setEnv(e);

    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => undefined);

    // Each time SetHub comes to the front: clear the icon badge and quietly
    // renew this device's push subscription (iOS can drop it).
    const onOpen = () => {
      if (document.visibilityState !== "visible") return;
      clearIconBadge();
      void ensurePushSubscription();
    };
    onOpen();
    document.addEventListener("visibilitychange", onOpen);

    // Count visits (once per browser session) and installed-app opens (once a day).
    if (!prefSession.get(K.counted)) {
      prefSession.set(K.counted, "1");
      prefLocal.set(K.visits, String(num(prefLocal.get(K.visits)) + 1));
    }
    if (e.standalone) {
      const today = new Date().toISOString().slice(0, 10);
      if (prefLocal.get(K.openedOn) !== today) {
        prefLocal.set(K.openedOn, today);
        track("opened_installed", e);
      }
    }

    const onBip = (ev: Event) => {
      ev.preventDefault();
      setBip(ev as BIPEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setMode("sheet");
      track("installed", e);
    };
    const onOpenRequest = () => {
      setMode("sheet");
      track("prompt_opened", e);
    };
    window.addEventListener("beforeinstallprompt", onBip);
    window.addEventListener("appinstalled", onInstalled);
    window.addEventListener(OPEN_INSTALL_EVENT, onOpenRequest);

    return () => {
      document.removeEventListener("visibilitychange", onOpen);
      window.removeEventListener("beforeinstallprompt", onBip);
      window.removeEventListener("appinstalled", onInstalled);
      window.removeEventListener(OPEN_INSTALL_EVENT, onOpenRequest);
    };
  }, []);

  const installable = env ? canInstallHere(env, Boolean(bip)) : false;

  // Decide whether to show something by itself, once the browser has had time to
  // say it can install. The card sits in the page, above the content, so it never
  // covers a button.
  useEffect(() => {
    if (!env) return;
    const t = setTimeout(() => {
      if (mode !== "hidden") return;
      const visits = num(prefLocal.get(K.visits));
      const justJoined = new URLSearchParams(window.location.search).has("welcome");
      const meaningful = visits >= 2 || justJoined;
      const resting = Date.now() - num(prefLocal.get(K.dismissedAt)) < WEEK || num(prefLocal.get(K.dismissals)) >= MAX_DISMISSALS;

      // 1. Not installed yet: offer it (or offer to leave the in-app browser).
      if (!env.standalone && meaningful && !resting && !prefSession.get(K.shownThisSession)) {
        // Desktop only when the browser has a real one-click install.
        const wanted = env.inApp ? env.mobile : env.mobile ? installable : Boolean(bip);
        if (wanted) {
          prefSession.set(K.shownThisSession, "1");
          setMode("card");
          track("prompt_shown", env);
          return;
        }
      }
      // 2. Installed (or a browser where push works without installing): offer notifications.
      const pushWorks = notificationsSupported() && !env.inApp && (env.standalone || env.os !== "ios");
      if (
        pushWorks &&
        Notification.permission === "default" &&
        (env.standalone || visits >= 2) &&
        Date.now() - num(prefLocal.get(K.notifyAt)) > WEEK
      ) {
        setNotify(true);
      }
    }, 1500);
    return () => clearTimeout(t);
  }, [env, bip, installable, mode]);

  const dismiss = useCallback(() => {
    prefLocal.set(K.dismissedAt, String(Date.now()));
    prefLocal.set(K.dismissals, String(num(prefLocal.get(K.dismissals)) + 1));
    setMode("hidden");
    track("prompt_dismissed", env);
  }, [env]);

  const nativeInstall = async () => {
    if (!bip) return setMode("sheet");
    track("install_clicked", env);
    await bip.prompt();
    const choice = await bip.userChoice.catch(() => ({ outcome: "dismissed" }));
    setBip(null);
    if (choice.outcome !== "accepted") setMode("hidden");
  };

  const enableNotifications = async () => {
    prefLocal.set(K.notifyAt, String(Date.now()));
    setNotify(false);
    try {
      if ((await Notification.requestPermission()) === "granted") {
        await ensurePushSubscription();
        track("notifications_on", env);
      }
    } catch {
      /* ignore */
    }
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      /* clipboard blocked */
    }
  };

  if (!env) return null;

  if (mode === "sheet") {
    return (
      <Portal>
      <InstallSheet
        env={env}
        canNative={Boolean(bip)}
        installable={installable}
        installed={installed}
        copied={copied}
        onClose={() => setMode("hidden")}
        onInstall={nativeInstall}
        onCopy={copyLink}
        onEnableNotifications={enableNotifications}
      />
      </Portal>
    );
  }

  if (mode === "card") {
    const inApp = env.inApp;
    return (
      <div className="mx-auto mb-5 max-w-[76rem]" role="region" aria-label="Get the SetHub app">
        <div className="card animate-pop flex items-start gap-3 p-4">
          <LogoMark size={40} variant="tile" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">{inApp ? "Open SetHub in your browser" : "Get the SetHub app"}</p>
            <p className="mt-0.5 text-xs leading-relaxed text-[var(--color-muted)]">
              {inApp
                ? `You're inside ${IN_APP_NAMES[inApp]}, which can't install apps or send SetHub notifications.`
                : "A home-screen icon with your unread count, and alerts for messages, dues and events."}
            </p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {inApp && env.os === "android" ? (
                <a href={openInChromeHref(window.location.href)} onClick={() => track("open_in_browser", env)} className="btn btn-primary btn-sm">
                  Open in Chrome
                </a>
              ) : !inApp && bip ? (
                <button type="button" onClick={nativeInstall} className="btn btn-primary btn-sm">
                  <IconDownload size={14} /> Install
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => setMode("sheet")}
                className={`btn btn-sm ${(inApp && env.os === "android") || (!inApp && bip) ? "btn-ghost" : "btn-primary"}`}
              >
                Show me how
              </button>
            </div>
          </div>
          <button type="button" onClick={dismiss} className="btn btn-quiet btn-icon -mr-1 -mt-1" aria-label="Not now">
            <IconClose size={15} />
          </button>
        </div>
      </div>
    );
  }

  if (notify) {
    return (
      <div className="mx-auto mb-5 max-w-[76rem]" role="region" aria-label="Turn on notifications">
        <div className="card animate-pop flex items-start gap-3 p-4">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[var(--color-brand-soft)] text-[var(--color-brand-dark)]">
            <IconBell size={19} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">Turn on notifications?</p>
            <p className="mt-0.5 text-xs leading-relaxed text-[var(--color-muted)]">
              Hear about new messages, replies to you, reactions, dues and events. You can mute any channel, and quiet hours are respected.
            </p>
            <div className="mt-2.5 flex gap-2">
              <button type="button" onClick={enableNotifications} className="btn btn-primary btn-sm">Turn on</button>
              <button
                type="button"
                onClick={() => { prefLocal.set(K.notifyAt, String(Date.now())); setNotify(false); }}
                className="btn btn-ghost btn-sm"
              >
                Not now
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return null;
}

/* ── The full sheet: steps for this exact browser ───────────────────────── */

type Step = { glyph: React.ReactNode; text: React.ReactNode };

function InstallSheet({
  env, canNative, installable, installed, copied, onClose, onInstall, onCopy, onEnableNotifications,
}: {
  env: InstallEnv;
  canNative: boolean;
  installable: boolean;
  installed: boolean;
  copied: boolean;
  onClose: () => void;
  onInstall: () => void;
  onCopy: () => void;
  onEnableNotifications: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const plan = useMemo(() => planFor(env, canNative, installable), [env, canNative, installable]);
  const permission = notificationsSupported() ? Notification.permission : "unsupported";

  return (
    <div className="fixed inset-0 z-[60]" role="dialog" aria-modal="true" aria-labelledby="install-title">
      <button aria-label="Close" onClick={onClose} className="absolute inset-0 bg-[var(--color-scrim)] backdrop-blur-[2px]" />
      <div
        className="sheet-up absolute inset-x-0 bottom-0 max-h-[88dvh] overflow-y-auto rounded-t-[1.6rem] bg-[var(--color-canvas)] px-5 pt-2 shadow-2xl sm:inset-x-auto sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:w-[26rem] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-[1.6rem] sm:pt-5"
        style={{ paddingBottom: "calc(1.5rem + env(safe-area-inset-bottom))" }}
      >
        <div className="mx-auto mb-3 mt-1 h-1.5 w-10 rounded-full bg-[var(--color-line-strong)] sm:hidden" aria-hidden="true" />
        <div className="flex items-start gap-3">
          <LogoMark size={44} variant="tile" />
          <div className="min-w-0 flex-1">
            <h2 id="install-title" className="font-display text-[1.12rem] font-semibold leading-snug">
              {env.standalone || installed ? "SetHub is installed" : plan.title}
            </h2>
            <p className="mt-0.5 text-sm leading-relaxed text-[var(--color-muted)]">
              {env.standalone || installed ? "Open it from your home screen or dock any time." : plan.intro}
            </p>
          </div>
          <button type="button" onClick={onClose} className="btn btn-quiet btn-icon -mr-2 -mt-1" aria-label="Close">
            <IconClose size={17} />
          </button>
        </div>

        {env.standalone || installed ? (
          <div className="mt-5">
            {permission === "default" ? (
              <button type="button" onClick={onEnableNotifications} className="btn btn-primary w-full">
                <IconBell size={16} /> Turn on notifications
              </button>
            ) : permission === "granted" ? (
              <p className="flex items-center gap-2 text-sm text-[var(--color-positive-ink)]"><IconCheck size={16} /> Notifications are on for this device.</p>
            ) : null}
          </div>
        ) : (
          <>
            {canNative && !env.inApp ? (
              <button type="button" onClick={onInstall} className="btn btn-primary mt-5 w-full">
                <IconDownload size={16} /> Install SetHub
              </button>
            ) : null}

            {plan.openInChrome ? (
              <a href={openInChromeHref(window.location.href)} className="btn btn-primary mt-5 w-full">Open in Chrome</a>
            ) : null}

            {plan.steps.length ? (
              <ol className="mt-5 space-y-3">
                {plan.steps.map((s, i) => (
                  <li key={i} className="flex items-center gap-3 rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-surface)] p-3">
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[var(--color-inverse)] text-xs font-semibold text-[var(--color-on-inverse)]">{i + 1}</span>
                    <span className="min-w-0 flex-1 text-sm leading-snug">{s.text}</span>
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[0.7rem] bg-[var(--color-brand-soft)] text-[var(--color-brand-dark)]">{s.glyph}</span>
                  </li>
                ))}
              </ol>
            ) : null}

            {plan.pointer ? (
              <p className={`mt-4 flex items-center justify-center gap-1.5 text-xs font-semibold text-[var(--color-brand-dark)] ${plan.pointer === "down" ? "" : "flex-row-reverse"}`}>
                <span aria-hidden="true" className={`inline-block text-base ${plan.pointer === "down" ? "animate-bounce" : "animate-bounce"}`}>
                  {plan.pointer === "down" ? "↓" : "↑"}
                </span>
                {plan.pointer === "down" ? "Share is in the bar at the bottom of your screen" : "Share is in the address bar at the top"}
              </p>
            ) : null}

            {plan.afterNote ? <p className="mt-4 text-xs leading-relaxed text-[var(--color-subtle)]">{plan.afterNote}</p> : null}

            {plan.copy ? (
              <button type="button" onClick={onCopy} className="btn btn-ghost mt-4 w-full">
                {copied ? <><IconCheck size={15} /> Link copied</> : <><IconCopy size={15} /> Copy link</>}
              </button>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}

function planFor(env: InstallEnv, canNative: boolean, installable: boolean) {
  const b = <strong>{BROWSER_NAMES[env.browser]}</strong>;
  const iosAfter = "Then open SetHub from your Home Screen and allow notifications when it asks.";

  // Inside WhatsApp, Instagram, Facebook…
  if (env.inApp) {
    const app = IN_APP_NAMES[env.inApp];
    if (env.os === "android") {
      return {
        title: "Open SetHub in Chrome",
        intro: `${app}'s built-in browser can't install apps or send notifications. Open this page in Chrome first. It takes one tap.`,
        openInChrome: true,
        steps: [
          { glyph: <Kebab />, text: <>If that button doesn’t work, tap <strong>⋮</strong> at the top right</> },
          { glyph: <Globe />, text: <>Choose <strong>Open in Chrome</strong> (or <strong>Open in browser</strong>)</> },
          { glyph: <Plus />, text: <>In Chrome, tap <strong>Install</strong> when SetHub offers it</> },
        ] as Step[],
        copy: true,
        afterNote: "Or copy the link and paste it into Chrome.",
        pointer: null,
      };
    }
    return {
      title: "Open SetHub in Safari",
      intro: `${app}'s built-in browser can't add apps to your Home Screen or send notifications. Open this page in Safari first.`,
      openInChrome: false,
      steps: [
        { glyph: <Dots />, text: <>Tap <strong>•••</strong> or the <strong>Safari/compass</strong> icon (usually at the top or bottom right)</> },
        { glyph: <Globe />, text: <>Choose <strong>Open in Safari</strong> (or <strong>Open in browser</strong>)</> },
        { glyph: <Share />, text: <>In Safari, tap <strong>Share</strong>, then <strong>Add to Home Screen</strong></> },
      ] as Step[],
      copy: true,
      afterNote: "Can’t find it? Copy the link, open Safari and paste it into the address bar.",
      pointer: null,
    };
  }

  if (env.os === "ios") {
    if (!installable) {
      return {
        title: "Open SetHub in Safari to install",
        intro: `On this version of iOS, only Safari can add apps to the Home Screen.`,
        openInChrome: false, steps: [] as Step[], copy: true, afterNote: "Copy the link, open Safari and paste it in.", pointer: null,
      };
    }
    const last: Step = { glyph: <Check />, text: <>Tap <strong>Add</strong>. SetHub appears on your Home Screen</> };
    if (env.browser === "safari") {
      return {
        title: "Add SetHub to your Home Screen",
        intro: "Three taps in Safari. You get an app icon with your unread count, and notifications.",
        openInChrome: false,
        steps: [
          { glyph: <Share />, text: <>Tap <strong>Share</strong> in the bar at the bottom. On newer iPhones, tap <strong>•••</strong> first</> },
          { glyph: <Plus />, text: <>Scroll down and tap <strong>Add to Home Screen</strong></> },
          last,
        ],
        copy: false, afterNote: iosAfter, pointer: "down" as const,
      };
    }
    if (env.browser === "chrome") {
      return {
        title: "Add SetHub to your Home Screen",
        intro: "Three taps in Chrome. You get an app icon with your unread count, and notifications.",
        openInChrome: false,
        steps: [
          { glyph: <Share />, text: <>Tap <strong>Share</strong> at the right of the address bar</> },
          { glyph: <Plus />, text: <>Tap <strong>Add to Home Screen</strong> (scroll down if you don’t see it)</> },
          last,
        ],
        copy: false, afterNote: iosAfter, pointer: "up" as const,
      };
    }
    return {
      title: "Add SetHub to your Home Screen",
      intro: <>A few taps in {b}. You get an app icon with your unread count, and notifications.</>,
      openInChrome: false,
      steps: [
        { glyph: <Menu />, text: <>Open the menu (<strong>☰</strong> or <strong>•••</strong>) and tap <strong>Share</strong></> },
        { glyph: <Plus />, text: <>Tap <strong>Add to Home Screen</strong></> },
        last,
      ],
      copy: false, afterNote: iosAfter, pointer: null,
    };
  }

  if (env.os === "android") {
    if (canNative) {
      return {
        title: "Install SetHub",
        intro: "One tap adds SetHub to your home screen, with an unread count and notifications.",
        openInChrome: false, steps: [] as Step[], copy: false, afterNote: null, pointer: null,
      };
    }
    const steps: Step[] =
      env.browser === "samsung"
        ? [
            { glyph: <Menu />, text: <>Tap <strong>≡</strong> at the bottom right</> },
            { glyph: <Plus />, text: <>Tap <strong>Add page to</strong>, then <strong>Home screen</strong></> },
            { glyph: <Check />, text: <>Tap <strong>Add</strong></> },
          ]
        : [
            { glyph: <Kebab />, text: <>Tap <strong>⋮</strong> at the top right</> },
            { glyph: <Plus />, text: <>Tap <strong>Install app</strong> (or <strong>Add to Home screen</strong>)</> },
            { glyph: <Check />, text: <>Tap <strong>Install</strong></> },
          ];
    return {
      title: "Install SetHub",
      intro: <>A few taps in {b} add SetHub to your home screen, with notifications.</>,
      openInChrome: false, steps, copy: false, afterNote: null, pointer: null,
    };
  }

  // Desktop
  if (canNative) {
    return {
      title: "Install SetHub on this computer",
      intro: "Opens in its own window from your dock or taskbar, with notifications.",
      openInChrome: false, steps: [] as Step[], copy: false, afterNote: null, pointer: null,
    };
  }
  if (env.os === "mac" && env.browser === "safari") {
    return {
      title: "Add SetHub to your Dock",
      intro: "Opens in its own window, with notifications.",
      openInChrome: false,
      steps: [
        { glyph: <Menu />, text: <>In the menu bar, choose <strong>File</strong> → <strong>Add to Dock</strong></> },
        { glyph: <Check />, text: <>Click <strong>Add</strong></> },
      ] as Step[],
      copy: false, afterNote: null, pointer: null,
    };
  }
  return {
    title: "Install SetHub",
    intro: <>{b} can’t install web apps. Open SetHub in Chrome, Edge or Safari and use their install option. Notifications still work here.</>,
    openInChrome: false, steps: [] as Step[], copy: true, afterNote: null, pointer: null,
  };
}

/* ── Small glyphs that look like the buttons people need to tap ─────────── */

const g = { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.9, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
function Share() { return <svg {...g}><path d="M12 3v12" /><path d="m8 7 4-4 4 4" /><path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1" /></svg>; }
function Plus() { return <svg {...g}><rect x="4" y="4" width="16" height="16" rx="4" /><path d="M12 8.5v7M8.5 12h7" /></svg>; }
function Check() { return <svg {...g}><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>; }
function Dots() { return <svg {...g}><circle cx="6" cy="12" r="1.2" fill="currentColor" /><circle cx="12" cy="12" r="1.2" fill="currentColor" /><circle cx="18" cy="12" r="1.2" fill="currentColor" /></svg>; }
function Kebab() { return <svg {...g}><circle cx="12" cy="6" r="1.2" fill="currentColor" /><circle cx="12" cy="12" r="1.2" fill="currentColor" /><circle cx="12" cy="18" r="1.2" fill="currentColor" /></svg>; }
function Menu() { return <svg {...g}><path d="M5 7h14M5 12h14M5 17h14" /></svg>; }
function Globe() { return <svg {...g}><circle cx="12" cy="12" r="8" /><path d="M4 12h16M12 4c2.5 2.6 2.5 13.4 0 16M12 4c-2.5 2.6-2.5 13.4 0 16" /></svg>; }
