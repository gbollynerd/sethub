"use client";

import { useEffect, useRef } from "react";

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Open dialogs, oldest first. Only the last one answers the keyboard. */
const stack: symbol[] = [];

/**
 * Keyboard behaviour for a modal dialog or sheet: moves focus inside when it
 * opens, keeps Tab cycling within it, closes on Escape, and hands focus back
 * to whatever opened it. Attach the returned ref to the role="dialog" element.
 */
export function useDialog<T extends HTMLElement = HTMLDivElement>(open: boolean, onClose: () => void) {
  const ref = useRef<T>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const me = Symbol();
    stack.push(me);
    const opener = document.activeElement as HTMLElement | null;
    // Read the node lazily: dialogs rendered through a portal mount a frame later.
    const items = () =>
      Array.from(ref.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []).filter(
        (el) => (el.offsetParent !== null || el === document.activeElement) && !el.closest("[inert]"),
      );
    let tries = 0;
    const focusFirst = () => {
      const node = ref.current;
      if (!node) {
        if (tries++ < 10) raf = requestAnimationFrame(focusFirst);
        return;
      }
      if (node.contains(document.activeElement)) return;
      // Prefer the first real control over the backdrop.
      const first = items()[0];
      if (!first) node.tabIndex = -1;
      (first ?? node).focus({ preventScroll: true });
    };
    let raf = requestAnimationFrame(focusFirst);

    function onKey(e: KeyboardEvent) {
      if (stack[stack.length - 1] !== me) return;
      if (e.key === "Escape") {
        e.stopPropagation();
        closeRef.current();
        return;
      }
      const node = ref.current;
      if (e.key !== "Tab" || !node) return;
      const list = items();
      if (!list.length) return;
      const firstEl = list[0];
      const lastEl = list[list.length - 1];
      if (!node.contains(document.activeElement)) {
        // Focus can drop to the page when the focused control is disabled or removed.
        e.preventDefault();
        (e.shiftKey ? lastEl : firstEl).focus();
      } else if (e.shiftKey && document.activeElement === firstEl) {
        e.preventDefault();
        lastEl.focus();
      } else if (!e.shiftKey && document.activeElement === lastEl) {
        e.preventDefault();
        firstEl.focus();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(raf);
      stack.splice(stack.indexOf(me), 1);
      document.removeEventListener("keydown", onKey);
      if (opener && document.contains(opener)) opener.focus({ preventScroll: true });
    };
  }, [open]);

  return ref;
}
