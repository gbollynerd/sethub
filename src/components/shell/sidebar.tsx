"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { ICONS, IconChevronDown, IconClose, IconMenu } from "@/components/icons";
import { WorkspaceSwitcher } from "@/components/shell/workspace-switcher";
import { badgeOf, bestMatch, navigation, type NavChild, type NavCounts } from "@/lib/nav";
import { ShareInviteButton, type ShareInviteData } from "@/components/invite/share-invite";
import type { Community, SetDepartment } from "@/lib/types";
import { Logo, LogoMark } from "@/components/brand";
import { prefLocal } from "@/lib/consent";

interface Props {
  setId: string;
  communities: Community[];
  departments: SetDepartment[];
  activeDepartmentId?: string | null;
  counts: NavCounts;
  canAdminister: boolean;
  /** The viewer's permissions in this set, for permission-gated sub-links. */
  permissions?: string[];
  departmentsEnabled?: boolean;
  shareInvite?: ShareInviteData | null;
  canInvite?: boolean;
  setLabel?: string;
}

export function Sidebar(props: Props) {
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    setCollapsed(prefLocal.get("sethub-sidebar-collapsed") === "true");
  }, []);

  function toggleCollapsed() {
    setCollapsed((value) => {
      const next = !value;
      prefLocal.set("sethub-sidebar-collapsed", String(next));
      return next;
    });
  }

  return (
    <>
      {/* Desktop rail */}
      <aside
        data-collapsed={collapsed}
        className="hidden w-[17.5rem] shrink-0 self-stretch border-r border-[var(--color-line)] bg-[var(--color-canvas-2)] transition-[width] duration-300 ease-out data-[collapsed=true]:w-[5.4rem] lg:block"
      >
        {/* The tinted column runs the full page height; the menu itself stays put while the page scrolls. */}
        <div className="sticky top-0 flex h-dvh max-h-[100lvh] flex-col">
        <div
          className="flex items-center justify-between gap-2 px-4 pb-1 pt-5 data-[collapsed=true]:justify-center"
          data-collapsed={collapsed}
        >
          {collapsed ? <LogoMark size={32} /> : <Logo />}
          <button
            type="button"
            onClick={toggleCollapsed}
            className="btn btn-quiet btn-icon shrink-0"
            aria-label={collapsed ? "Expand navigation" : "Collapse navigation"}
            title={collapsed ? "Expand navigation" : "Collapse navigation"}
          >
            <IconMenu size={18} />
          </button>
        </div>
        <SidebarBody {...props} collapsed={collapsed} />
        </div>
      </aside>
    </>
  );
}

function SidebarBody({
  setId,
  communities,
  departments,
  activeDepartmentId,
  counts,
  canAdminister,
  permissions = [],
  departmentsEnabled = true,
  shareInvite = null,
  canInvite = false,
  setLabel = "your set",
  onNavigate,
  collapsed = false,
}: Props & { onNavigate?: () => void; collapsed?: boolean }) {
  const pathname = usePathname();
  const sections = navigation(setId, { departments: departmentsEnabled, permissions });
  // One link is "current": the closest match among the menus this viewer sees.
  const current = bestMatch(
    sections.filter((s) => s.title !== "Administration" || canAdminister),
    pathname,
    `/s/${setId}`,
  );

  return (
    <div className="scroll-slim flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pb-6 pt-3">
      {!collapsed ? (
        <WorkspaceSwitcher
          communities={communities}
          activeSetId={setId}
          departments={departments}
          activeDepartmentId={activeDepartmentId}
        />
      ) : null}

      <nav aria-label="Main" className="flex flex-col gap-5">
        {sections.map((section, si) => {
          if (section.title === "Administration" && !canAdminister) return null;
          return (
            <div key={section.title ?? si}>
              {section.title && !collapsed ? (
                <p className="mb-1.5 px-2 text-[0.68rem] font-semibold uppercase tracking-[0.13em] text-[var(--color-subtle)]">
                  {section.title}
                </p>
              ) : collapsed && section.title ? (
                <div className="mx-auto my-2 h-px w-8 bg-[var(--color-line)]" aria-hidden="true" />
              ) : null}
              <ul className="space-y-0.5">
                {section.items.map((item) => {
                  const Icon = ICONS[item.icon];
                  const active = current === item.href || (item.children ?? []).some((c) => c.href === current);
                  const badge = badgeOf(counts, item.badge);

                  return (
                    <li key={item.href}>
                      <NavRow
                        href={item.href}
                        label={item.label}
                        altLabel={item.altLabel}
                        active={active}
                        icon={<Icon size={19} />}
                        badge={badge}
                        childrenLinks={item.children}
                        counts={counts}
                        current={current}
                        onNavigate={onNavigate}
                        collapsed={collapsed}
                      />
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>

      {/* Members share the admin-approved link; admins also manage links.
          Hidden for members when sharing is off, so there are no dead ends. */}
      {!collapsed && (shareInvite || canInvite) ? (
        <div className="mt-auto rounded-[var(--radius-lg)] bg-[var(--color-brand-deep)] p-4 text-white">
          <p className="font-display text-sm font-semibold">Bring the whole set in</p>
          <p className="mt-1 text-xs leading-relaxed text-white/90">
            Share an invite link on WhatsApp and your classmates land straight in this community.
          </p>
          {shareInvite ? (
            <ShareInviteButton
              invite={shareInvite}
              setLabel={setLabel}
              className="btn btn-sm mt-3 w-full bg-white text-[var(--color-brand-deep)] hover:bg-white/90"
            >
              Share invite link
            </ShareInviteButton>
          ) : null}
          {canInvite ? (
            <Link
              href={`/s/${setId}/admin/invites`}
              onClick={onNavigate}
              className={shareInvite
                ? "mt-2 block text-center text-xs font-semibold text-white underline-offset-2 hover:underline"
                : "btn btn-sm mt-3 w-full bg-white text-[var(--color-brand-deep)] hover:bg-white/90"}
            >
              {shareInvite ? "Manage invite links" : "Create invite link"}
            </Link>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function NavRow({
  href,
  label,
  icon,
  active,
  badge,
  childrenLinks,
  counts = {},
  current,
  onNavigate,
  collapsed = false,
  altLabel,
}: {
  counts?: NavCounts;
  href: string;
  label: string;
  altLabel?: string;
  icon: React.ReactNode;
  active: boolean;
  badge: number;
  childrenLinks?: NavChild[];
  current: string | null;
  onNavigate?: () => void;
  collapsed?: boolean;
}) {
  const [expanded, setExpanded] = useState(active);
  // Open the sub-menu when you land on one of its pages.
  useEffect(() => {
    if (active) setExpanded(true);
  }, [active]);

  return (
    <>
      <div className="flex items-center">
        <Link
          href={href}
          onClick={onNavigate}
          data-active={active}
          aria-current={current === href ? "page" : undefined}
          aria-label={collapsed ? (badge > 0 ? `${altLabel ?? label}, ${badge} new` : altLabel ?? label) : altLabel}
          className={`nav-item min-w-0 flex-1 ${collapsed ? "justify-center px-0" : ""}`}
          title={collapsed ? label : undefined}
        >
          <span className="relative grid place-items-center">
            {icon}
            {collapsed && badge > 0 ? (
              <span className="absolute -right-1.5 -top-1 h-2.5 w-2.5 rounded-full bg-[var(--color-brand-strong)] ring-2 ring-[var(--color-canvas-2)]" aria-hidden="true" />
            ) : null}
          </span>
          {!collapsed ? <span className="min-w-0 flex-1 truncate">{label}</span> : null}
          {!collapsed ? <CountPill n={badge} /> : null}
        </Link>
        {childrenLinks?.length && !collapsed ? (
          <button
            type="button"
            aria-label={`${altLabel ?? label} sub-menu`}
            aria-expanded={expanded}
            onClick={() => setExpanded((v) => !v)}
            className="ml-0.5 rounded-md p-1 text-[var(--color-subtle)] transition hover:bg-[var(--color-surface)] hover:text-[var(--color-ink)]"
          >
            <IconChevronDown size={14} className={expanded ? "rotate-180" : ""} />
          </button>
        ) : null}
      </div>

      {childrenLinks?.length && expanded && !collapsed ? (
        <ul className="ml-[1.65rem] mt-0.5 space-y-0.5 border-l border-[var(--color-line)] pl-3">
          {childrenLinks.map((c, i) => (
            <li key={c.href}>
              {c.group && c.group !== childrenLinks[i - 1]?.group ? (
                <p className={`px-2 pb-0.5 text-[0.66rem] font-semibold uppercase tracking-[0.08em] text-[var(--color-subtle)] ${i > 0 ? "pt-2.5" : "pt-1"}`}>
                  {c.group}
                </p>
              ) : null}
              <Link
                href={c.href}
                onClick={onNavigate}
                data-active={current === c.href}
                aria-current={current === c.href ? "page" : undefined}
                className="flex items-center gap-2 rounded-[var(--radius-xs)] px-2 py-1.5 text-[0.83rem] font-medium text-[var(--color-muted)] transition hover:bg-[var(--color-surface)] hover:text-[var(--color-ink)] data-[active=true]:font-semibold data-[active=true]:text-[var(--color-brand-deep)]"
              >
                <span className="min-w-0 flex-1 truncate">{c.label}</span>
                <CountPill n={badgeOf(counts, c.badge)} small />
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
}

/** The number next to a menu link: same look for every feature (Finance, Chat, Settings…). */
function CountPill({ n, small = false }: { n: number; small?: boolean }) {
  if (n <= 0) return null;
  return (
    <span
      className={`tabular grid shrink-0 place-items-center rounded-full bg-[var(--color-brand-strong)] font-semibold text-white ${small ? "h-[1.05rem] min-w-[1.05rem] px-1 text-[0.6rem]" : "h-5 min-w-5 px-1.5 text-[0.66rem]"}`}
    >
      {n > 99 ? "99+" : n}
    </span>
  );
}
