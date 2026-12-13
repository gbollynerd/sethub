"use client";

import { useEffect } from "react";

/**
 * Deep links into a form: `?focus=<field id>` scrolls that field into view,
 * puts the cursor in it and highlights it briefly. Used by the dashboard's
 * "Finish your profile" chips so each one lands on the exact field.
 */
export function FocusField() {
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("focus");
    if (!id) return;
    const t = setTimeout(() => {
      const el = document.getElementById(id);
      if (!el) return;
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      if (el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement || el instanceof HTMLButtonElement) {
        el.focus({ preventScroll: true });
      }
      const box = (el.closest("label") as HTMLElement | null) ?? el.parentElement ?? el;
      box.classList.add("focus-flash");
      setTimeout(() => box.classList.remove("focus-flash"), 2600);
    }, 150);
    return () => clearTimeout(t);
  }, []);
  return null;
}
