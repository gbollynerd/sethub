"use client";

import { useEffect, useState, type ReactNode } from "react";

/**
 * Renders its children only at one screen size (the sidebar's, 1024px). The bell
 * sits in two places and must run once, or each notification would pop up twice.
 */
export function OnlyWhen({ wide, children }: { wide: boolean; children: ReactNode }) {
  const [match, setMatch] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const sync = () => setMatch(mq.matches === wide);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, [wide]);
  // Same size as the bell, so nothing moves when it appears.
  return match ? children : <span aria-hidden="true" className="block h-[2.6rem] w-[2.6rem]" />;
}
