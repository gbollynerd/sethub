"use client";

import Link, { useLinkStatus } from "next/link";
import { useEffect, useRef } from "react";
import { Spinner } from "@/components/forms";

const Busy = () => (useLinkStatus().pending ? <Spinner size={12} /> : null);
export type Choice = { key: string; label: string; href: string };

/** The parts of the dashboard. A strip that scrolls sideways when it doesn't fit. */
export function ViewTabs({ views, active }: { views: Choice[]; active: string }) {
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = nav.current, tab = el?.querySelector<HTMLElement>("[aria-current]");
    if (el && tab) el.scrollLeft = tab.offsetLeft - (el.clientWidth - tab.offsetWidth) / 2;
  }, [active]);
  return (
    <nav ref={nav} aria-label="Dashboard sections" className="no-scrollbar relative -mx-4 flex gap-5 overflow-x-auto border-b border-[var(--color-line)] px-4 sm:mx-0 sm:px-0">
      {views.map((v) => (
        <Link key={v.key} href={v.href} scroll={false} aria-current={v.key === active ? "page" : undefined}
          className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap text-sm font-semibold ${v.key === active ? "text-[var(--color-ink)] shadow-[inset_0_-3px_0_var(--color-brand)]" : "text-[var(--color-muted)] hover:text-[var(--color-ink)]"}`}>
          {v.label}<Busy />
        </Link>
      ))}
    </nav>
  );
}

export function RangePicker({ ranges, active }: { ranges: Choice[]; active: string }) {
  return (
    <nav aria-label="Period" className="inline-flex max-w-full rounded-full border border-[var(--color-line)] bg-[var(--color-surface)] p-1">
      {ranges.map((r) => (
        <Link key={r.key} href={r.href} scroll={false} aria-current={r.key === active ? "true" : undefined}
          className={`inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-[0.8rem] font-semibold min-[380px]:px-3 sm:px-4 ${r.key === active ? "bg-[var(--color-inverse)] text-[var(--color-on-inverse)]" : "text-[var(--color-muted)] hover:text-[var(--color-ink)]"}`}>
          {r.label}<Busy />
        </Link>
      ))}
    </nav>
  );
}
