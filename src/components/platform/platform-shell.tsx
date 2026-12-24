import Link from "next/link";
import type { ReactNode } from "react";
import { Logo, LogoMark } from "@/components/brand";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { OnlyWhen } from "@/components/platform/only-when";
import { AppBadgeSync } from "@/components/pwa/app-badge-sync";
import { PwaManager } from "@/components/pwa/pwa-manager";
import { RedrawNudge } from "@/components/shell/redraw-nudge";
import { PlatformNav, type PlatformNavItem } from "@/components/platform/platform-nav";
import { getCommunities, getProfile } from "@/lib/workspace";
import { createClient } from "@/lib/supabase/server";
import { holds, type PlatformAccess, type PlatformPerm } from "@/lib/platform-perms";

export type PlatformTab = "dashboard" | "sets" | "notifications" | "schools" | "people" | "team" | "activity";
const TABS: Array<PlatformNavItem & { key: PlatformTab; perm?: PlatformPerm | PlatformPerm[] }> = [
  { key: "dashboard", label: "Dashboard", href: "/platform", icon: "chart", perm: "numbers.view" },
  { key: "sets", label: "Sets & requests", href: "/platform/sets", icon: "community" },
  { key: "notifications", label: "Notifications", href: "/platform/notifications", icon: "bell" },
  { key: "schools", label: "Schools", href: "/platform/schools", icon: "school", perm: "schools.manage" },
  { key: "people", label: "People", href: "/platform/people", icon: "people", perm: "people.view" },
  { key: "team", label: "Admin team", href: "/platform/team", icon: "shield", perm: "team.manage" },
  { key: "activity", label: "Logs", href: "/platform/activity", icon: "clock", perm: ["team.manage", "sets.verify", "schools.manage", "sets.delete"] },
];

/** What's waiting for this admin. Row security already limits each count to what they may see. */
async function waitingCount(access: PlatformAccess) {
  const db = await createClient();
  const head = { count: "exact" as const, head: true };
  const none = Promise.resolve({ count: 0 });
  const verify = holds(access, "sets.verify");
  const counts = await Promise.all([
    verify ? db.from("set_verification_requests").select("id", head).eq("status", "pending") : none,
    verify ? db.from("set_reports").select("id", head).eq("status", "open") : none,
    holds(access, "schools.manage") ? db.from("school_recommendations").select("id", head).eq("status", "pending") : none,
    holds(access, "sets.delete") ? db.from("set_deletion_requests").select("id", head).eq("status", "pending") : none,
  ]);
  return counts.reduce((sum, c) => sum + (c.count ?? 0), 0);
}

/** Frame for every SetHub admin page: a sidebar on wide screens, a tab strip on small ones. */
export async function PlatformShell({ access, active, title, intro, action, children }: {
  access: PlatformAccess; active: PlatformTab; title: string; intro?: ReactNode; action?: ReactNode; children: ReactNode;
}) {
  const [communities, profile, waiting] = await Promise.all([getCommunities(), getProfile(), waitingCount(access)]);
  const items = TABS.filter((t) => !t.perm || [t.perm].flat().some((x) => holds(access, x))).map(({ key, label, href, icon }) => ({
    key, label, href, icon, badge: key === "sets" ? waiting : 0,
  }));
  // An admin who isn't in any set has no list of sets to go to.
  const mySets = communities.length ? <Link href="/app?switch=1" className="btn btn-quiet btn-sm justify-start">My sets</Link> : null;

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[15rem_minmax(0,1fr)]">
      <a href="#admin-main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:rounded-full focus:bg-[var(--color-inverse)] focus:px-4 focus:py-2 focus:text-[var(--color-on-inverse)]">
        Skip to content
      </a>

      <aside className="hidden border-r border-[var(--color-line)] bg-[var(--color-surface)] lg:block">
        <div className="sticky top-0 flex h-dvh flex-col overflow-y-auto px-3.5 py-5">
          <div className="px-2"><Logo href="/platform" /></div>
          <p className="mt-1 px-2 text-xs font-semibold text-[var(--color-muted)]">Admin</p>
          <div className="mt-6"><PlatformNav items={items} active={active} layout="side" /></div>
          <div className="mt-auto flex flex-col gap-1 border-t border-[var(--color-line)] pt-4">
            <p className="truncate px-3 pb-1 text-sm font-semibold">{profile?.display_name ?? "SetHub admin"}</p>
            <Link href="/account" className="btn btn-quiet btn-sm justify-start">My account</Link>
            {mySets}
            <SignOutButton className="btn btn-quiet btn-sm w-full justify-start" />
          </div>
        </div>
      </aside>

      <div className="min-w-0">
        <header className="sticky top-0 z-30 border-b border-[var(--color-line)] bg-[var(--color-canvas)]/95 backdrop-blur lg:hidden">
          <div className="flex items-center justify-between gap-2 px-4 pt-3 sm:px-6">
            <Link href="/platform" aria-label="SetHub admin" className="min-[400px]:hidden"><LogoMark size={28} /></Link>
            <span className="hidden min-[400px]:block"><Logo href="/platform" compact /></span>
            <div className="flex items-center gap-0.5">
              {mySets}
              <Link href="/account" className="btn btn-quiet btn-sm max-sm:px-3">Account</Link>
              <SignOutButton />
              <OnlyWhen wide={false}><NotificationBell allHref="/platform/notifications" /></OnlyWhen>
            </div>
          </div>
          <PlatformNav items={items} active={active} layout="strip" />
        </header>

        <main id="admin-main" tabIndex={-1} className="mx-auto w-full max-w-[84rem] px-4 pb-14 pt-6 outline-none sm:px-6 lg:px-8 lg:pt-8">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="min-w-0">
              <h1 className="t-h1">{title}</h1>
              {intro ? <p className="mt-1 max-w-2xl text-sm text-[var(--color-muted)]">{intro}</p> : null}
            </div>
            <div className="flex max-w-full flex-wrap items-center gap-3">
              {action}
              <div className="hidden lg:block"><OnlyWhen wide><NotificationBell allHref="/platform/notifications" /></OnlyWhen></div>
            </div>
          </div>
          <PwaManager />
          {children}
        </main>
      </div>
      <AppBadgeSync />
      <RedrawNudge />
    </div>
  );
}
