import Link from "next/link";
import type { ReactNode } from "react";
import { SignOutButton } from "@/components/account/sign-out-button";
import { getCommunities } from "@/lib/workspace";
import { Logo } from "@/components/brand";
import { holds, type PlatformAccess, type PlatformPerm } from "@/lib/platform-perms";

export type PlatformTab = "sets" | "schools" | "people" | "team" | "activity" | "numbers";
const TABS: Array<{ key: PlatformTab; label: string; href: string; perm?: PlatformPerm }> = [
  { key: "sets", label: "Sets & requests", href: "/platform" },
  { key: "schools", label: "Schools", href: "/platform/schools", perm: "schools.manage" },
  { key: "people", label: "People", href: "/platform/people", perm: "people.view" },
  { key: "team", label: "Admin team", href: "/platform/team", perm: "team.manage" },
  { key: "activity", label: "Activity", href: "/platform/activity", perm: "team.manage" },
  { key: "numbers", label: "Numbers", href: "/platform/numbers", perm: "numbers.view" },
];

/** Frame for every SetHub admin page: logo, the sections this admin can open, and the page heading. */
export async function PlatformShell({ access, active, title, intro, action, children }: {
  access: PlatformAccess; active: PlatformTab; title: string; intro?: ReactNode; action?: ReactNode; children: ReactNode;
}) {
  // An admin who isn't in any set has no list of sets to go to.
  const communities = await getCommunities();
  return (
    <div className="mx-auto min-h-dvh max-w-[64rem] px-4 py-6 sm:px-5 sm:py-8">
      <div className="flex items-center justify-between gap-3">
        <Logo href="/platform" />
        <div className="flex items-center gap-1">
          <Link href="/account" className="btn btn-quiet btn-sm">My account</Link>
          {communities.length ? <Link href="/app?switch=1" className="btn btn-quiet btn-sm">My sets</Link> : null}
          <SignOutButton />
        </div>
      </div>
      <nav aria-label="SetHub admin" className="no-scrollbar -mx-4 mt-5 flex gap-1.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
        {TABS.filter((t) => !t.perm || holds(access, t.perm)).map((t) => (
          <Link key={t.key} href={t.href} aria-current={t.key === active ? "page" : undefined}
            className={`chip shrink-0 whitespace-nowrap ${t.key === active ? "chip-brand" : "hover:border-[var(--color-ink)]"}`}>
            {t.label}
          </Link>
        ))}
      </nav>
      <div className="mt-6 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="t-h1">{title}</h1>
          {intro ? <p className="mt-1 max-w-2xl text-sm text-[var(--color-muted)]">{intro}</p> : null}
        </div>
        {action}
      </div>
      {children}
    </div>
  );
}
