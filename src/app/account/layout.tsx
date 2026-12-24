import Link from "next/link";
import { Suspense } from "react";
import { Logo } from "@/components/brand";
import { SignOutButton } from "@/components/account/sign-out-button";
import { BackToSet } from "@/components/account/back-to-set";
import { PullToRefresh } from "@/components/shell/pull-to-refresh";
import { PwaManager } from "@/components/pwa/pwa-manager";

export default function AccountLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-30 border-b border-[var(--color-line)] bg-[var(--color-canvas)]/92 backdrop-blur">
        <div className="mx-auto flex max-w-[52rem] items-center justify-between gap-3 px-4 py-3 sm:px-8">
          <Logo href="/app" compact />
          <Suspense fallback={<Link href="/app?switch=1" className="btn btn-ghost btn-sm">← My communities</Link>}>
            <BackToSet />
          </Suspense>
        </div>
        <nav className="no-scrollbar mx-auto flex max-w-[52rem] gap-1.5 overflow-x-auto px-4 pb-2.5 sm:px-8" aria-label="Account">
          <Link href="/account" className="chip shrink-0">Personal details</Link>
          <Link href="/account#privacy" className="chip shrink-0">Privacy</Link>
          <Link href="/account/notifications" className="chip shrink-0">Notifications</Link>
          <Link href="/account/business" className="chip shrink-0">My business</Link>
        </nav>
      </header>
      <main className="mx-auto max-w-[52rem] px-4 py-8 sm:px-8 sm:py-10">
        <PwaManager />
        {children}
        <div className="mt-8 flex justify-center"><SignOutButton /></div>
      </main>
      <PullToRefresh />
    </div>
  );
}
