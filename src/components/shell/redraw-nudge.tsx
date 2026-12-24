"use client";

import { useEffect, useState } from "react";

const AFTER_MS = [500, 1200, 2500, 5000];

/**
 * After a form is sent, Next sometimes gets the new page but never draws it:
 * React parks the update behind the loading placeholder and isn't woken again,
 * which leaves the old page, or a blank one, until a reload. Any state change
 * makes React retry parked updates, so make a few harmless ones.
 */
export function RedrawNudge() {
  const [, tick] = useState(0);
  useEffect(() => {
    let timers: number[] = [];
    const onSubmit = () => {
      timers.forEach(window.clearTimeout);
      timers = AFTER_MS.map((ms) => window.setTimeout(() => tick((n) => n + 1), ms));
    };
    document.addEventListener("submit", onSubmit, true);
    return () => {
      document.removeEventListener("submit", onSubmit, true);
      timers.forEach(window.clearTimeout);
    };
  }, []);
  return null;
}
