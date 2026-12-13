"use client";

import { useDialog } from "@/lib/use-dialog";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { ICONS, IconClose, IconMore, IconSchool, IconChevron, IconUserPlus, IconDownload } from "@/components/icons";
import { openInstallSheet } from "@/components/pwa/pwa-manager";
import { isStandaloneNow } from "@/lib/install-env";
import { ShareInviteButton, type ShareInviteData } from "@/components/invite/share-invite";
import type { IconName } from "@/components/icons";
import { badgeOf, bestMatch, navigation, type NavCounts } from "@/lib/nav";
import { Portal } from "@/components/portal";

type Counts = NavCounts;

function Badge({ n }: { n: number }) {
  if (n <= 0) return null;
  return (
    <span className="absolute -right-2 -top-1.5 grid h-[1.05rem] min-w-[1.05rem] place-items-center rounded-full bg-[var(--color-critical-ink)] px-1 text-[0.6rem] font-bold leading-none text-white ring-2 ring-[var(--color-surface)]">
      {n > 99 ? "99+" : n}
    </span>
  );
}

/**
 * Phone-only app shell: a fixed bottom tab bar with the four places people go
 * most, plus a "More" sheet holding everything else. Hidden from lg upwards,
 * where the sidebar takes over.
 */
export function BottomNav({
  setId,
  setName,
  counts,
  canAdminister,
  departmentsEnabled = true,
  permissions = [],
  shareInvite = null,
  canInvite = false,
}: {
  shareInvite?: ShareInviteData | null;
  canInvite?: boolean;
  setId: string;
  setName: string;
  counts: Counts;
  canAdminister: boolean;
  departmentsEnabled?: boolean;
  /** For permission-gated menu links. */
  permissions?: string[];
}) {
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);
  const sheetRef = useDialog(moreOpen, () => setMoreOpen(false));
  const base = `/s/${setId}`;

  // Close the sheet whenever the route changes.
  useEffect(() => setMoreOpen(false), [pathname]);

  // Lock background scroll while the sheet is open.
  useEffect(() => {
    if (!moreOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [moreOpen]);

  const tabs: Array<{ label: string; href: string; icon: IconName; match: (p: string) => boolean; badge?: number }> = [
    { label: "Home", href: base, icon: "home", match: (p) => p === base },
    { label: "People", href: `${base}/people`, icon: "people", match: (p) => p.startsWith(`${base}/people`) },
    { label: "Chat", href: `${base}/chat`, icon: "chat", match: (p) => p.startsWith(`${base}/chat`), badge: counts.unread ?? 0 },
    { label: "Community", href: `${base}/community`, icon: "community", match: (p) => p.startsWith(`${base}/community`), badge: counts.community ?? 0 },
  ];
  const onTab = tabs.some((t) => t.match(pathname));

  // Everything not already on the tab bar, flattened into tiles.
  const navSections = navigation(setId, { departments: departmentsEnabled, permissions }).filter(
    (s) => s.title !== "Administration" || canAdminister,
  );
  const current = bestMatch(navSections, pathname, base);
  const tiles = navSections.flatMap((s) => s.items).filter((i) => !tabs.some((t) => t.href === i.href));
  // "More" carries the total of everything waiting inside it.
  const moreBadge = tiles.reduce((n, i) => n + badgeOf(counts, i.badge), 0);

  return (
    <>
      <nav
        aria-label="Main"
        className="bottom-nav fixed inset-x-0 bottom-0 z-40 border-t border-[var(--color-line)] bg-[var(--color-surface)]/95 backdrop-blur-md lg:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <ul className="mx-auto grid h-[var(--tabbar-h)] max-w-lg grid-cols-5">
          {tabs.map((t) => {
            const active = t.match(pathname);
            const I = ICONS[t.icon];
            return (
              <li key={t.label}>
                <Link
                  href={t.href}
                  aria-current={active ? "page" : undefined}
                  className={`tabbar-item ${active ? "tabbar-item-active" : ""}`}
                >
                  <span className="relative">
                    <I size={23} />
                    <Badge n={t.badge ?? 0} />
                  </span>
                  <span>{t.label}</span>
                </Link>
              </li>
            );
          })}
          <li>
            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              className={`tabbar-item w-full ${!onTab || moreOpen ? "tabbar-item-active" : ""}`}
              aria-haspopup="dialog"
              aria-expanded={moreOpen}
            >
              <span className="relative">
                <IconMore size={23} />
                <Badge n={moreBadge} />
              </span>
              <span>More</span>
            </button>
          </li>
        </ul>
      </nav>

      {moreOpen ? (
        <Portal>
<div ref={sheetRef} className="text-[var(--color-ink)] fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="More">
          <button
            aria-label="Close"
            onClick={() => setMoreOpen(false)}
            className="absolute inset-0 bg-[var(--color-ink)]/40 backdrop-blur-[2px]"
          />
          <div
            className="sheet-up absolute inset-x-0 bottom-0 mx-auto max-h-[85dvh] max-w-3xl overflow-y-auto rounded-t-[1.6rem] bg-[var(--color-canvas)] px-4 pt-2 shadow-2xl"
            style={{ paddingBottom: "calc(1.25rem + env(safe-area-inset-bottom))" }}
          >
            <div className="mx-auto mb-3 mt-1 h-1.5 w-10 rounded-full bg-[var(--color-line-strong)]" aria-hidden="true" />
            <div className="mb-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="t-eyebrow">You&apos;re in</p>
                <p className="truncate font-display text-[1.05rem] font-semibold">{setName}</p>
              </div>
              <button onClick={() => setMoreOpen(false)} className="btn btn-quiet btn-icon" aria-label="Close">
                <IconClose size={18} />
              </button>
            </div>

            <ul className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 md:grid-cols-5">
              {tiles.map((item) => {
                const I = ICONS[item.icon];
                const active = current === item.href || (item.children ?? []).some((c) => c.href === current);
                const badge = badgeOf(counts, item.badge);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className={`flex aspect-[1.05] flex-col items-center justify-center gap-2 rounded-[var(--radius-md)] border p-2 [@media(orientation:landscape)]:aspect-auto [@media(orientation:landscape)]:py-3 text-center text-[0.76rem] font-semibold leading-tight transition active:scale-[0.97] ${
                        active
                          ? "border-[var(--color-brand)] bg-[var(--color-brand-soft)] text-[var(--color-brand-deep)]"
                          : "border-[var(--color-line)] bg-[var(--color-surface)] text-[var(--color-ink-2)]"
                      }`}
                    >
                      <span className="relative grid h-10 w-10 place-items-center rounded-full bg-[var(--color-brand-soft)] text-[var(--color-brand-dark)]">
                        <I size={21} />
                        <Badge n={badge} />
                      </span>
                      {item.altLabel ?? item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>

            {shareInvite ? (
              <ShareInviteButton
                invite={shareInvite}
                setLabel={setName}
                className="mt-4 flex w-full items-center gap-3 rounded-[var(--radius-md)] bg-[var(--color-brand-strong)] px-4 py-3.5 text-left text-sm font-semibold text-white"
              >
                <IconUserPlus size={19} />
                <span className="flex-1">Invite classmates</span>
                <IconChevron size={16} className="text-white/80" />
              </ShareInviteButton>
            ) : canInvite ? (
              <Link
                href={`${base}/admin/invites`}
                className="mt-4 flex items-center gap-3 rounded-[var(--radius-md)] bg-[var(--color-brand-strong)] px-4 py-3.5 text-sm font-semibold text-white"
              >
                <IconUserPlus size={19} />
                <span className="flex-1">Invite classmates</span>
                <IconChevron size={16} className="text-white/80" />
              </Link>
            ) : null}

            <Link
              href="/app?switch=1"
              className="mt-4 flex items-center gap-3 rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-surface)] px-4 py-3.5 text-sm font-semibold"
            >
              <IconSchool size={19} className="text-[var(--color-brand-dark)]" />
              <span className="flex-1">Switch community</span>
              <IconChevron size={16} className="text-[var(--color-subtle)]" />
            </Link>

            <GetTheAppRow onOpen={() => setMoreOpen(false)} />
          </div>
        </div>
</Portal>
      ) : null}
    </>
  );
}

/** "Get the app" in the More sheet; hidden once SetHub runs as an installed app. */
function GetTheAppRow({ onOpen }: { onOpen: () => void }) {
  const [show, setShow] = useState(false);
  useEffect(() => setShow(!isStandaloneNow()), []);
  if (!show) return null;
  return (
    <button
      type="button"
      onClick={() => { onOpen(); openInstallSheet(); }}
      className="mt-2.5 flex w-full items-center gap-3 rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-surface)] px-4 py-3.5 text-left text-sm font-semibold"
    >
      <IconDownload size={19} className="text-[var(--color-brand-dark)]" />
      <span className="flex-1">Get the app</span>
      <span className="text-xs font-medium text-[var(--color-subtle)]">Icon & alerts</span>
    </button>
  );
}
