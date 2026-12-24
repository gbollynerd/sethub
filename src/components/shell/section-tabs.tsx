"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { badgeOf, bestMatch, navigation, type BadgeKey, type NavCounts } from "@/lib/nav";

/**
 * On phones, sections with sub-pages (Community, Finances, Events, Resources,
 * Manage set) get a swipeable tab strip under the top bar — the same sub-nav
 * the desktop sidebar shows as nested links.
 */
export function SectionTabs({
  setId,
  counts = {},
  canAdminister,
  departmentsEnabled = true,
  permissions = [],
}: {
  setId: string;
  counts?: NavCounts;
  canAdminister: boolean;
  departmentsEnabled?: boolean;
  permissions?: string[];
}) {
  const pathname = usePathname();
  const stripRef = useRef<HTMLElement>(null);

  const sections = navigation(setId, { departments: departmentsEnabled, permissions }).filter(
    (s) => s.title !== "Administration" || canAdminister,
  );
  // The closest menu link to this page decides the section (so /finances/dues
  // shows Manage set's tabs, not Finances').
  const current = bestMatch(sections, pathname, `/s/${setId}`);
  const section = sections
    .flatMap((s) => s.items)
    .filter((i) => i.children?.length)
    .find((i) => i.href === current || i.children!.some((c) => c.href === current));
  const active = section?.children?.some((c) => c.href === current) ? current ?? undefined : undefined;

  // Fade whichever edge has more tabs hidden past it, so it's clear the strip scrolls.
  const [edges, setEdges] = useState({ left: false, right: false });
  const measure = useCallback(() => {
    const el = stripRef.current;
    if (!el) return;
    setEdges({ left: el.scrollLeft > 4, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 });
  }, []);

  useEffect(() => {
    // Centre the current tab by scrolling the strip only. scrollIntoView would
    // also scroll the page, sliding the whole screen sideways on phones.
    const strip = stripRef.current;
    const tab = strip?.querySelector<HTMLElement>("[data-active='true']");
    if (strip && tab) strip.scrollLeft = tab.offsetLeft - (strip.clientWidth - tab.offsetWidth) / 2;
    measure();
  }, [active, measure]);

  useEffect(() => {
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [measure]);

  if (!section) return null;

  const tabs: Array<{ label: string; href: string; group?: string; badge?: BadgeKey }> = [
    ...(section.children!.some((c) => c.href === section.href) ? [] : [{ label: "Overview", href: section.href }]),
    ...section.children!,
  ];
  const activeHref = active ?? (pathname === section.href ? section.href : undefined);

  return (
    <nav
      ref={stripRef}
      onScroll={measure}
      style={{
        maskImage: `linear-gradient(to right, ${edges.left ? "transparent, #000 2.5rem" : "#000, #000"}, ${edges.right ? "#000 calc(100% - 2.5rem), transparent" : "#000, #000"})`,
        WebkitMaskImage: `linear-gradient(to right, ${edges.left ? "transparent, #000 2.5rem" : "#000, #000"}, ${edges.right ? "#000 calc(100% - 2.5rem), transparent" : "#000, #000"})`,
      }}
      className="no-scrollbar relative -mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1 lg:hidden"
      aria-label={`${section.altLabel ?? section.label} sections`}
    >
      {tabs.map((t, i) => {
        const on = t.href === activeHref;
        const heading = t.group && t.group !== tabs[i - 1]?.group ? t.group : null;
        return (
          <span key={t.href} className="flex shrink-0 items-center gap-2">
            {heading ? (
              <span className={`shrink-0 text-[0.66rem] font-semibold uppercase tracking-[0.08em] text-[var(--color-subtle)] ${i > 0 ? "ml-2 border-l border-[var(--color-line)] pl-3" : ""}`}>
                {heading}
              </span>
            ) : null}
          <Link
            href={t.href}
            aria-current={on ? "page" : undefined}
            data-active={on}
            className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-2 text-[0.82rem] font-semibold transition ${
              on
                ? "border-transparent bg-[var(--color-inverse)] text-[var(--color-on-inverse)]"
                : "border-[var(--color-line)] bg-[var(--color-surface)] text-[var(--color-ink-2)]"
            }`}
          >
            {t.label}
            {badgeOf(counts, t.badge) > 0 ? (
              <span className="tabular grid h-[1.05rem] min-w-[1.05rem] place-items-center rounded-full bg-[var(--color-brand-fill)] px-1 text-[0.6rem] font-semibold text-white">
                {badgeOf(counts, t.badge) > 99 ? "99+" : badgeOf(counts, t.badge)}
              </span>
            ) : null}
          </Link>
          </span>
        );
      })}
    </nav>
  );
}
