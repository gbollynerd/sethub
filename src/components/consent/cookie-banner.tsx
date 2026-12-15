"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Portal } from "@/components/portal";
import { OPEN_SETTINGS_EVENT, readConsent, saveConsent } from "@/lib/consent";

function Row({
  title, body, checked, onChange, locked, note,
}: { title: string; body: string; checked: boolean; onChange?: (v: boolean) => void; locked?: boolean; note?: string }) {
  return (
    <div className="flex items-start justify-between gap-4 rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-surface)] p-3.5">
      <div className="min-w-0">
        <p className="text-sm font-semibold">{title}</p>
        <p className="mt-0.5 text-xs leading-relaxed text-[var(--color-muted)]">{body}</p>
      </div>
      <button
        type="button" role="switch" aria-checked={checked} aria-label={title}
        disabled={locked} onClick={() => onChange?.(!checked)}
        className="flex shrink-0 items-center gap-2 text-xs font-medium text-[var(--color-muted)] disabled:cursor-not-allowed"
      >
        {note ? <span>{note}</span> : null}
        <span className={`relative h-6 w-11 rounded-full transition ${checked ? "bg-[var(--color-brand-strong)]" : "bg-[var(--color-line-strong)]"} ${locked ? "opacity-60" : ""}`}>
          <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${checked ? "left-[1.375rem]" : "left-0.5"}`} />
        </span>
      </button>
    </div>
  );
}

/**
 * Cookie banner + settings dialog. Shown until a choice is made (and again
 * after 6 months or a policy change). "Necessary only" is as easy as
 * "Accept all", nothing is pre-ticked, and the choice can be changed any time
 * from "Cookie settings".
 */
export function CookieBanner() {
  const [mode, setMode] = useState<"hidden" | "banner" | "settings">("hidden");
  const [preferences, setPreferences] = useState(false);

  useEffect(() => {
    const existing = readConsent();
    if (!existing) setMode("banner");
    else setPreferences(existing.preferences);
    const open = () => {
      setPreferences(readConsent()?.preferences ?? false);
      setMode("settings");
    };
    window.addEventListener(OPEN_SETTINGS_EVENT, open);
    return () => window.removeEventListener(OPEN_SETTINGS_EVENT, open);
  }, []);

  const choose = useCallback((prefs: boolean) => {
    saveConsent({ preferences: prefs });
    setPreferences(prefs);
    setMode("hidden");
  }, []);

  useEffect(() => {
    if (mode !== "settings") return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMode(readConsent() ? "hidden" : "banner");
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mode]);

  if (mode === "hidden") return null;

  if (mode === "banner") {
    return (
      <Portal>
        <section
          role="region" aria-label="Cookie choices"
          className="text-[var(--color-ink)] fixed inset-x-2 bottom-[calc(var(--tabbar-h)+env(safe-area-inset-bottom)+0.5rem)] z-[95] lg:bottom-5 mx-auto max-w-2xl rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-surface)] p-3 shadow-[var(--shadow-lift)] sm:inset-x-3 sm:p-5"
        >
          {/* Phones get a slim bar: one line of text and two buttons side by side,
              so the banner never covers the page's main button. */}
          <p className="hidden font-display text-[0.98rem] font-semibold sm:block">Cookies on SetHub</p>
          <p className="text-[0.8125rem] leading-snug text-[var(--color-muted)] sm:mt-1.5 sm:text-sm sm:leading-relaxed">
            <span className="sm:hidden">Essential cookies keep you signed in. No advertising or tracking.{" "}</span>
            <span className="hidden sm:inline">
              We use essential cookies to keep you signed in and secure. With your OK we&apos;ll also remember small
              preferences on this device, like your sidebar layout. No advertising or tracking cookies.{" "}
            </span>
            <Link href="/cookies" className="font-semibold text-[var(--color-brand-dark)] underline-offset-2 hover:underline">Cookie policy</Link>
            <span className="sm:hidden">
              {" · "}
              <button type="button" onClick={() => setMode("settings")} className="font-semibold text-[var(--color-brand-dark)] underline-offset-2 hover:underline">Choose</button>
            </span>
          </p>
          <div className="mt-2.5 grid grid-cols-2 gap-2 sm:mt-4 sm:flex sm:items-center">
            <button type="button" onClick={() => choose(false)} className="btn btn-ghost btn-sm sm:flex-1">Necessary only</button>
            <button type="button" onClick={() => choose(true)} className="btn btn-primary btn-sm sm:flex-1">Accept all</button>
            <button type="button" onClick={() => setMode("settings")} className="btn btn-quiet btn-sm hidden sm:inline-flex">Choose</button>
          </div>
        </section>
      </Portal>
    );
  }

  return (
    <Portal>
      <div className="text-[var(--color-ink)] fixed inset-0 z-[96] flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-labelledby="cookie-settings-title">
        <button type="button" aria-label="Close" onClick={() => setMode(readConsent() ? "hidden" : "banner")} className="absolute inset-0 bg-[var(--color-ink)]/45 backdrop-blur-sm" />
        <div className="sheet-up relative w-full max-w-lg rounded-t-[1.6rem] bg-[var(--color-canvas)] p-5 shadow-2xl sm:rounded-[var(--radius-xl)] sm:p-6" style={{ paddingBottom: "calc(1.25rem + env(safe-area-inset-bottom))" }}>
          <h2 id="cookie-settings-title" className="t-h3">Cookie settings</h2>
          <p className="mt-1 text-sm text-[var(--color-muted)]">
            Choose what SetHub may store on this device. You can change this any time from “Cookie settings”.
          </p>
          <div className="mt-4 space-y-2.5">
            <Row title="Strictly necessary" body="Keep you signed in, remember whether to keep you signed in, protect forms, and remember these choices." checked locked note="Always on" />
            <Row title="Preferences" body="Remember your sidebar layout, prompts you've dismissed and where “← Settings” should take you." checked={preferences} onChange={setPreferences} />
            <Row title="Analytics" body="SetHub doesn't use analytics or advertising cookies. Visits are counted without cookies." checked={false} locked note="Not used" />
          </div>
          <div className="mt-5 flex flex-col gap-2 sm:flex-row">
            <button type="button" onClick={() => choose(false)} className="btn btn-ghost btn-sm sm:flex-1">Necessary only</button>
            <button type="button" onClick={() => choose(preferences)} className="btn btn-primary btn-sm sm:flex-1">Save choices</button>
          </div>
          <p className="mt-3 text-center text-xs text-[var(--color-subtle)]">
            <Link href="/cookies" className="underline-offset-2 hover:underline" onClick={() => setMode("hidden")}>Read the cookie policy</Link>
          </p>
        </div>
      </div>
    </Portal>
  );
}

/** Footer/settings link that reopens the dialog. */
export function CookieSettingsLink({ className = "", children = "Cookie settings" }: { className?: string; children?: React.ReactNode }) {
  return (
    <button type="button" onClick={() => window.dispatchEvent(new Event(OPEN_SETTINGS_EVENT))} className={className}>
      {children}
    </button>
  );
}
