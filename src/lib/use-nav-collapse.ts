"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const DOWN = 24; // px scrolled down before the menu shrinks
const UP = 16; // px scrolled back up before it opens
const TOP = 48; // always open this close to the top
const SETTLE = 500; // ms after a page change: scroll jumps are the browser's, not the reader's

/**
 * Phones and tablets: true while the floating menu should be a single button.
 * Scrolling down shrinks it, scrolling up or reaching the top opens it.
 *
 * Follows the page, plus any inner list marked data-nav-scroll. Positions are
 * clamped because iOS bounces past both ends, and the bounce back would
 * otherwise read as a change of direction.
 */
export function useNavCollapse(pathname: string) {
  const [collapsed, setCollapsed] = useState(false);
  // Where the current run of scrolling is measured from: the furthest point
  // reached in the direction last travelled.
  const anchor = useRef(0);
  const last = useRef<EventTarget | null>(null);
  const settledAt = useRef(0);

  useEffect(() => {
    setCollapsed(false);
    last.current = null;
    settledAt.current = Date.now() + SETTLE;
  }, [pathname]);

  useEffect(() => {
    const onScroll = (e: Event) => {
      const t = e.target;
      const inner = t instanceof HTMLElement && t !== document.documentElement ? t : null;
      if (inner && inner.dataset.navScroll === undefined) return;
      const el = inner ?? document.documentElement;
      const max = Math.max(0, el.scrollHeight - el.clientHeight);
      const y = Math.min(max, Math.max(0, inner ? inner.scrollTop : window.scrollY));

      if (last.current !== t || Date.now() < settledAt.current) {
        last.current = t;
        anchor.current = y;
        return;
      }
      if (y <= TOP) {
        anchor.current = y;
        setCollapsed(false);
      } else if (y - anchor.current > DOWN) {
        anchor.current = y;
        setCollapsed(true);
      } else if (anchor.current - y > UP) {
        anchor.current = y;
        setCollapsed(false);
      }
    };
    // Scroll events don't bubble; capture catches inner lists too.
    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
    return () => document.removeEventListener("scroll", onScroll, { capture: true });
  }, []);

  const expand = useCallback(() => {
    last.current = null; // measure afresh from wherever the page is now
    setCollapsed(false);
  }, []);

  return { collapsed, expand };
}
