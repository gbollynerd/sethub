import Link from "next/link";
import { Logo, LogoMark } from "@/components/brand";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { getCommunities, getUser } from "@/lib/workspace";

export default async function OnboardingLayout({ children }: { children: React.ReactNode }) {
  const [user, communities] = await Promise.all([getUser(), getCommunities()]);
  return (
    <div className="min-h-dvh">
      <header className="border-b border-[var(--color-line)]">
        <div className="mx-auto flex max-w-[52rem] items-center justify-between px-5 py-4 sm:px-8">
          <Link href="/app" aria-label="SetHub home" className="min-[375px]:hidden"><LogoMark size={28} /></Link>
          <span className="hidden min-[375px]:block"><Logo href="/app" /></span>
          <div className="flex items-center gap-1">
            {/* With no sets yet, /app sends people straight back here. */}
            {communities.length ? <Link href="/app?switch=1" className="btn btn-quiet btn-sm shrink-0 whitespace-nowrap max-sm:px-3 max-[374px]:px-2">My communities</Link> : null}
            <SignOutButton />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-[52rem] px-5 py-12 sm:px-8 sm:py-16">
        {children}
        {user?.email ? (
          <p className="mt-10 text-sm text-[var(--color-muted)]">
            Signed in as <span className="font-semibold text-[var(--color-ink-2)]">{user.email}</span>. If that&apos;s the wrong account, sign out and use the other one.
          </p>
        ) : null}
      </main>
    </div>
  );
}
