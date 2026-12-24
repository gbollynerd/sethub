"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { Icon } from "@/components/icons";

export type PlatformNavItem = { key: string; label: string; href: string; icon: string; badge?: number };

export function PlatformNav({ items, active, layout }: { items: PlatformNavItem[]; active: string; layout: "side" | "strip" }) {
  const strip = useRef<HTMLElement>(null);
  // Bring the current tab into view by scrolling only the strip, not the page.
  useEffect(() => {
    const el = strip.current;
    const tab = el?.querySelector<HTMLElement>("[aria-current='page']");
    if (el && tab) el.scrollLeft = tab.offsetLeft - (el.clientWidth - tab.offsetWidth) / 2;
  }, [active]);

  const badge = (n?: number) => n ? (
    <span className="ml-auto grid h-5 min-w-5 place-items-center rounded-full bg-[var(--color-critical-fill)] px-1.5 text-[0.68rem] font-bold text-white">
      {n > 99 ? "99+" : n}<span className="sr-only"> waiting</span>
    </span>
  ) : null;

  if (layout === "strip") {
    return (
      <nav ref={strip} aria-label="SetHub admin" className="no-scrollbar relative flex gap-1 overflow-x-auto px-4 pb-2.5 pt-2 sm:px-6">
        {items.map((t) => (
          <Link key={t.key} href={t.href} aria-current={t.key === active ? "page" : undefined}
            className={`inline-flex min-h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-sm font-semibold ${t.key === active ? "bg-[var(--color-inverse)] text-[var(--color-on-inverse)]" : "text-[var(--color-ink-2)] hover:bg-[var(--color-surface)]"}`}>
            {t.label}{badge(t.badge)}
          </Link>
        ))}
      </nav>
    );
  }
  return (
    <nav aria-label="SetHub admin">
      <ul className="space-y-1">
        {items.map((t) => (
          <li key={t.key}>
            <Link href={t.href} aria-current={t.key === active ? "page" : undefined}
              className={`flex min-h-11 items-center gap-3 rounded-[var(--radius-sm)] px-3 text-sm font-semibold transition ${t.key === active ? "bg-[var(--color-brand-soft)] text-[var(--color-brand-deep)]" : "text-[var(--color-ink-2)] hover:bg-[var(--color-surface-2)]"}`}>
              <Icon name={t.icon} size={20} />{t.label}{badge(t.badge)}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
