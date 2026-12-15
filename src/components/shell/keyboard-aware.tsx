"use client";

import { useEffect } from "react";

/** Fields that bring up the on-screen keyboard. */
const TYPING = 'input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="color"]):not([type="file"]):not([type="button"]):not([type="submit"]):not([type="reset"]):not([type="hidden"]), textarea, select, [contenteditable="true"]';

/**
 * Phones and tablets: keeps the bottom tab bar out of the way of the keyboard.
 *
 * - While a text field has focus, <html> gets .typing and the tab bar hides.
 *   Focus is a dependable signal; measuring the screen to guess whether the
 *   keyboard is open is not (the installed app on newer iOS reports sizes that
 *   don't change), and a wrong guess left the bar floating mid-screen.
 * - .kb-open and --vvh (the visible height) still let the chat fit above the
 *   keyboard.
 * - When typing ends, iOS can leave fixed bars where they were while the
 *   keyboard was up. Re-showing the bar and nudging the scroll position makes
 *   it place them again, at the real bottom of the screen.
 */
export function KeyboardAware() {
  useEffect(() => {
    if (!window.matchMedia?.("(pointer: coarse)").matches) return;
    const root = document.documentElement;
    const vv = window.visualViewport;
    const timers: number[] = [];
    const later = (fn: () => void, ms: number) => timers.push(window.setTimeout(fn, ms));

    const relayout = () => {
      const y = window.scrollY;
      window.scrollTo(window.scrollX, y + 1);
      window.scrollTo(window.scrollX, y);
      const nav = document.querySelector<HTMLElement>(".bottom-nav");
      if (nav) {
        nav.style.display = "none";
        void nav.offsetHeight; // force layout
        nav.style.display = "";
      }
    };

    const measure = () => {
      if (!vv) return;
      root.style.setProperty("--vvh", `${Math.round(vv.height)}px`);
      // Where the visible area starts: iOS pans the page under the keyboard,
      // so the chat pins itself here rather than trusting the page position.
      root.style.setProperty("--vvt", `${Math.max(0, Math.round(vv.offsetTop))}px`);
      // iOS bug: after the keyboard closes, the installed app can keep the
      // visible area shifted up (visualViewport.offsetTop stays above 0) and
      // fixed bars follow it, so the tab bar floats with page showing under
      // it. When nobody is typing or zoomed in, push the bar back down by
      // that amount.
      const standalone =
        window.matchMedia?.("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
      const typingNow = root.classList.contains("typing");
      const stuck = standalone && !typingNow && Math.abs(vv.scale - 1) < 0.01 ? Math.max(0, Math.round(vv.offsetTop)) : 0;
      root.style.setProperty("--vv-stuck", `${stuck}px`);
      const open = window.innerHeight - vv.height > 140 || root.classList.contains("typing");
      if (open !== root.classList.contains("kb-open")) {
        root.classList.toggle("kb-open", open);
        // iOS pans the page to show the field; with the chat now fitting the
        // visible area, put the page back so its header stays in view.
        if (open && document.querySelector(".chat-frame")) later(() => window.scrollTo(0, 0), 50);
      }
    };

    const onFocusIn = (e: FocusEvent) => {
      const t = e.target as Element | null;
      if (!t?.matches?.(TYPING)) return;
      root.classList.add("typing");
      measure();
    };
    const onFocusOut = () => {
      // Moving from one field to the next fires focusout then focusin: wait a beat.
      later(() => {
        if (document.activeElement?.matches?.(TYPING)) return;
        root.classList.remove("typing");
        measure();
        // Once now, and again after the keyboard has finished sliding away.
        later(relayout, 60);
        later(() => { measure(); relayout(); }, 450);
      }, 80);
    };


    measure();
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("focusout", onFocusOut);
    vv?.addEventListener("resize", measure);
    vv?.addEventListener("scroll", measure);
    window.addEventListener("orientationchange", measure);
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("focusout", onFocusOut);
      vv?.removeEventListener("resize", measure);
      vv?.removeEventListener("scroll", measure);
      window.removeEventListener("orientationchange", measure);
      root.classList.remove("kb-open", "typing");
    };
  }, []);
  return null;
}
