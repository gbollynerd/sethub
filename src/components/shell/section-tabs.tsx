"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { navigation } from "@/lib/nav";

/**
 * On phones, sections with sub-pages (Community, Finances, Events, Resources,
 * Manage set) get a swipeable tab strip under the top bar — the same sub-nav
 * the desktop sidebar shows as nested links.
 */
export function SectionTabs({ setId, canAdminister, departmentsEnabled = true }: { setId: string; canAdminister: boolean; departmentsEnabled?: boolean }) {
  const pathname = usePathname();
  const stripRef = useRef<HTMLDivElement>(null);

  const items = navigation(setId, { departments: departmentsEnabled })
    .filter((s) => s.title !== "Administration" || canAdminister)
    .flatMap((s) => s.items)
    .filter((i) => i.children?.length);

  const section = items.find(
    (i) =>
      pathname === i.href ||
      pathname.startsWith(i.href + "/") ||
      i.children!.some((c) => pathname === c.href || pathname.startsWith(c.href + "/")),
  );

  // Longest matching child is the active tab (so /finances/dues beats /finances).
  const active = section?.children
    ?.filter((c) => pathname === c.href || pathname.startsWith(c.href + "/"))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;

  useEffect(() => {
    stripRef.current?.querySelector<HTMLElement>("[data-active='true']")?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [active]);

  if (!section) return null;

  const tabs = [
    ...(section.children!.some((c) => c.href === section.href) ? [] : [{ label: "Overview", href: section.href }]),
    ...section.children!,
  ];
  const activeHref = active ?? (pathname === section.href ? section.href : undefined);

  return (
    <div
      ref={stripRef}
      className="no-scrollbar -mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1 lg:hidden"
      role="tablist"
      aria-label={section.label}
    >
      {tabs.map((t) => {
        const on = t.href === activeHref;
        return (
          <Link
            key={t.href}
            href={t.href}
            role="tab"
            aria-selected={on}
            data-active={on}
            className={`shrink-0 whitespace-nowrap rounded-full border px-3.5 py-2 text-[0.82rem] font-semibold transition ${
              on
                ? "border-transparent bg-[var(--color-ink)] text-white"
                : "border-[var(--color-line)] bg-[var(--color-surface)] text-[var(--color-ink-2)]"
            }`}
          >
            {t.label}
          </Link>
        );
      })}
    </div>
  );
}
