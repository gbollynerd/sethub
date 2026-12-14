"use client";

import { useEffect } from "react";
import { isStandaloneNow } from "@/lib/install-env";

/**
 * Phones: when the on-screen keyboard opens, mark <html> with .kb-open and
 * expose the visible height as --vvh, so CSS can hide the bottom tab bar and
 * fit the chat above the keyboard instead of letting the browser squash it.
 */
export function KeyboardAware() {
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const root = document.documentElement;
    const update = () => {
      const open = window.innerHeight - vv.height > 140;
      root.style.setProperty("--vvh", `${Math.round(vv.height)}px`);
      // iPhone Safari and Chrome (both WebKit) sometimes leave bottom: 0 bars
      // above the real bottom of the screen while the toolbar moves, and after
      // the keyboard closes. Line the tab bar up with the visible bottom edge.
      // Not needed, and harmful, when there's no browser toolbar to chase: in the
      // installed app, on pages too short to scroll, and during the rubber-band
      // bounce past either end (which used to leave the bar stuck too high with
      // a strip of white under it).
      const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
      const bouncing = window.scrollY < 0 || window.scrollY > maxScroll;
      const shift =
        open || vv.scale > 1.01 || isStandaloneNow() || maxScroll <= 1 || bouncing
          ? 0
          : Math.round(vv.offsetTop + vv.height - window.innerHeight);
      root.style.setProperty("--nav-shift", `${Math.max(-160, Math.min(160, shift))}px`);
      if (open !== root.classList.contains("kb-open")) {
        root.classList.toggle("kb-open", open);
        // When the keyboard closes, nudge the page by a pixel: iOS 26 can keep
        // a stale viewport offset until the page scrolls again.
        if (!open) window.setTimeout(() => { window.scrollBy(0, 1); window.scrollBy(0, -1); update(); }, 60);
        // iOS pans the page to show the field; with the layout now fitting the
        // visible area, put the page back so the header stays in view.
        if (open && document.querySelector(".chat-frame")) window.setTimeout(() => window.scrollTo(0, 0), 50);
      }
    };
    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("orientationchange", update);
    // After a fling or bounce settles, measure once more.
    let settle = 0;
    const afterTouch = () => { window.clearTimeout(settle); settle = window.setTimeout(update, 350); };
    window.addEventListener("touchend", afterTouch, { passive: true });
    return () => {
      window.clearTimeout(settle);
      window.removeEventListener("touchend", afterTouch);
      window.removeEventListener("scroll", update);
      window.removeEventListener("orientationchange", update);
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
      root.classList.remove("kb-open");
    };
  }, []);
  return null;
}
