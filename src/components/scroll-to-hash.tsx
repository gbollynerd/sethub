"use client";

import { useEffect } from "react";

/**
 * Brings #id into view once the page has rendered (and whenever the hash
 * changes), then focuses its first field. Browsers sometimes jump before a
 * long page has finished laying out, which leaves phones at the top.
 */
export function ScrollToHash({ id, focus = true }: { id: string; focus?: boolean }) {
  useEffect(() => {
    const go = () => {
      if (window.location.hash !== `#${id}`) return;
      const el = document.getElementById(id);
      if (!el) return;
      requestAnimationFrame(() => {
        // Vertical only: never shift the page sideways.
        window.scrollTo({ top: window.scrollY + el.getBoundingClientRect().top - 88, behavior: "smooth" });
        if (focus) {
          const field = el.querySelector<HTMLElement>("select, input:not([type=hidden]), textarea, button");
          window.setTimeout(() => field?.focus({ preventScroll: true }), 450);
        }
      });
    };
    const t = window.setTimeout(go, 120);
    window.addEventListener("hashchange", go);
    return () => { window.clearTimeout(t); window.removeEventListener("hashchange", go); };
  }, [id, focus]);
  return null;
}
