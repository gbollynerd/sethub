"use client";

import { useRouter, usePathname } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { isStandaloneNow } from "@/lib/install-env";

const TRIGGER = 70; // px of (damped) pull needed to refresh
const MAX = 110;

/**
 * Pull down from the top of a page to refresh it — for SetHub installed on a
 * phone, where there's no browser reload button or built-in pull-to-refresh.
 * In a phone browser the browser's own gesture already does this, so we stay
 * out of the way there. Chat conversations are left alone: pulling there
 * scrolls back through older messages.
 */
export function PullToRefresh() {
  const router = useRouter();
  const pathname = usePathname();
  const [enabled, setEnabled] = useState(false);
  const [pull, setPull] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [pending, startTransition] = useTransition();
  const startY = useRef<number | null>(null);
  const pullRef = useRef(0);
  const startedAt = useRef(0);

  const off = /\/chat\/[^/]+/.test(pathname);

  useEffect(() => {
    const coarse = window.matchMedia?.("(pointer: coarse)").matches;
    setEnabled(isStandaloneNow() && !!coarse);
  }, []);

  // Finish once the refreshed page has arrived (and the spinner has been seen).
  useEffect(() => {
    if (!refreshing || pending) return;
    const wait = Math.max(0, 600 - (Date.now() - startedAt.current));
    const t = setTimeout(() => {
      setRefreshing(false);
      setPull(0);
      pullRef.current = 0;
    }, wait);
    return () => clearTimeout(t);
  }, [refreshing, pending]);

  useEffect(() => {
    if (!enabled || off) return;

    const blocked = (target: EventTarget | null) => {
      // Not inside a sheet/dialog, or an element that scrolls on its own and isn't at its top.
      let el = target as HTMLElement | null;
      if (document.querySelector('[aria-modal="true"]')) return true;
      while (el && el !== document.body) {
        if (el.dataset?.noPullRefresh !== undefined) return true;
        const oy = getComputedStyle(el).overflowY;
        if ((oy === "auto" || oy === "scroll") && el.scrollHeight > el.clientHeight && el.scrollTop > 0) return true;
        el = el.parentElement;
      }
      return false;
    };

    const onStart = (e: TouchEvent) => {
      if (refreshing || e.touches.length !== 1 || window.scrollY > 0 || blocked(e.target)) {
        startY.current = null;
        return;
      }
      startY.current = e.touches[0].clientY;
    };
    const onMove = (e: TouchEvent) => {
      if (startY.current === null) return;
      const dy = e.touches[0].clientY - startY.current;
      if (dy <= 0 || window.scrollY > 0) {
        if (pullRef.current) { pullRef.current = 0; setPull(0); }
        return;
      }
      // Damped, so it feels like a pull rather than a drag.
      const d = Math.min(MAX, dy * 0.5);
      pullRef.current = d;
      setPull(d);
      if (e.cancelable) e.preventDefault();
    };
    const onEnd = () => {
      if (startY.current === null) return;
      startY.current = null;
      if (pullRef.current >= TRIGGER) {
        navigator.vibrate?.(10);
        startedAt.current = Date.now();
        setRefreshing(true);
        setPull(TRIGGER);
        startTransition(() => router.refresh());
      } else {
        pullRef.current = 0;
        setPull(0);
      }
    };

    window.addEventListener("touchstart", onStart, { passive: true });
    window.addEventListener("touchmove", onMove, { passive: false });
    window.addEventListener("touchend", onEnd);
    window.addEventListener("touchcancel", onEnd);
    return () => {
      window.removeEventListener("touchstart", onStart);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onEnd);
      window.removeEventListener("touchcancel", onEnd);
    };
  }, [enabled, off, refreshing, router]);

  if (!enabled || off || (pull === 0 && !refreshing)) return null;

  const progress = Math.min(1, pull / TRIGGER);
  const ready = progress >= 1;
  return (
    <div
      className="pointer-events-none fixed inset-x-0 z-[45] flex justify-center lg:hidden"
      style={{
        top: "calc(env(safe-area-inset-top) + 3.6rem)",
        transform: `translateY(${pull - 40}px)`,
        transition: startY.current === null ? "transform 220ms ease-out" : "none",
      }}
      role="status"
      aria-live="polite"
    >
      <span
        className="grid h-10 w-10 place-items-center rounded-full bg-[var(--color-surface)] text-[var(--color-brand-strong)] shadow-[0_6px_20px_rgba(27,27,47,0.16)] ring-1 ring-[var(--color-line)]"
        style={{ opacity: Math.max(0.3, progress) }}
      >
        <svg
          width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4"
          strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
          className={refreshing ? "animate-spin" : ""}
          style={refreshing ? undefined : { transform: `rotate(${progress * 270}deg)` }}
        >
          <path d="M20 12a8 8 0 1 1-2.34-5.66" />
          <path d="M20 4v5h-5" />
        </svg>
        <span className="sr-only">{refreshing ? "Refreshing" : ready ? "Release to refresh" : "Pull to refresh"}</span>
      </span>
    </div>
  );
}
