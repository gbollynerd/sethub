"use client";

import { useEffect } from "react";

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
      if (open !== root.classList.contains("kb-open")) {
        root.classList.toggle("kb-open", open);
        // iOS pans the page to show the field; with the layout now fitting the
        // visible area, put the page back so the header stays in view.
        if (open && document.querySelector(".chat-frame")) window.setTimeout(() => window.scrollTo(0, 0), 50);
      }
    };
    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
      root.classList.remove("kb-open");
    };
  }, []);
  return null;
}
