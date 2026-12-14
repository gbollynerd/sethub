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
      queuePlace();
    };

    const measure = () => {
      if (!vv) return;
      root.style.setProperty("--vvh", `${Math.round(vv.height)}px`);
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

    // The installed app on newer iOS can draw the bottom: 0 tab bar some way
    // above the real bottom of the screen, with page showing underneath. Measure
    // where the bar's bottom edge actually is, compare it with the bottom of
    // what's visible, and move it by exactly the difference. When the bar is
    // already in place the difference is 0, so nothing moves while you scroll.
    let frame = 0;
    const debug = new URLSearchParams(location.search).has("navdebug");
    let panel: HTMLDivElement | null = null;
    const placeNav = () => {
      frame = 0;
      const nav = document.querySelector<HTMLElement>(".bottom-nav");
      if (!nav || nav.offsetParent === null && getComputedStyle(nav).display === "none") return;
      if (root.classList.contains("typing")) return;
      const current = parseFloat(root.style.getPropertyValue("--nav-fix")) || 0;
      const rect = nav.getBoundingClientRect();
      const natural = rect.bottom - current;
      const visibleBottom = vv ? vv.offsetTop + vv.height : window.innerHeight;
      const maxScroll = root.scrollHeight - window.innerHeight;
      const bouncing = window.scrollY < 0 || window.scrollY > maxScroll + 1;
      let fix = Math.round(visibleBottom - natural);
      if (Math.abs(fix) < 2 || Math.abs(fix) > 240 || (vv && vv.scale > 1.01)) fix = 0;
      if (!bouncing && fix !== current) root.style.setProperty("--nav-fix", `${fix}px`);
      if (debug) {
        panel ??= Object.assign(document.createElement("div"), {
          style: "position:fixed;top:60px;left:8px;z-index:9999;background:#000c;color:#fff;font:11px/1.4 monospace;padding:6px 8px;border-radius:8px;pointer-events:none;white-space:pre",
        });
        if (!panel.isConnected) document.body.appendChild(panel);
        panel.textContent = [
          `innerH ${window.innerHeight}  clientH ${root.clientHeight}  screenH ${screen.height}`,
          `vv h ${vv?.height.toFixed(1)}  top ${vv?.offsetTop.toFixed(1)}  scale ${vv?.scale.toFixed(2)}`,
          `nav bottom ${rect.bottom.toFixed(1)}  natural ${natural.toFixed(1)}  fix ${fix}`,
          `scrollY ${Math.round(window.scrollY)}  max ${maxScroll}  standalone ${matchMedia("(display-mode: standalone)").matches}`,
        ].join("\n");
      }
    };
    const queuePlace = () => { if (!frame) frame = requestAnimationFrame(placeNav); };

    measure();
    queuePlace();
    later(queuePlace, 300);
    later(queuePlace, 1200);
    window.addEventListener("scroll", queuePlace, { passive: true });
    window.addEventListener("resize", queuePlace);
    window.addEventListener("pageshow", queuePlace);
    vv?.addEventListener("resize", queuePlace);
    vv?.addEventListener("scroll", queuePlace);
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("focusout", onFocusOut);
    vv?.addEventListener("resize", measure);
    window.addEventListener("orientationchange", measure);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", queuePlace);
      window.removeEventListener("resize", queuePlace);
      window.removeEventListener("pageshow", queuePlace);
      vv?.removeEventListener("resize", queuePlace);
      vv?.removeEventListener("scroll", queuePlace);
      panel?.remove();
      timers.forEach((t) => window.clearTimeout(t));
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("focusout", onFocusOut);
      vv?.removeEventListener("resize", measure);
      window.removeEventListener("orientationchange", measure);
      root.classList.remove("kb-open", "typing");
    };
  }, []);
  return null;
}
