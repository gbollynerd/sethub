import Link from "next/link";
import { Logo } from "@/components/brand";
import { SignOutButton } from "@/components/account/sign-out-button";
import { getCommunities, getUser } from "@/lib/workspace";

export default async function OnboardingLayout({ children }: { children: React.ReactNode }) {
  const [user, communities] = await Promise.all([getUser(), getCommunities()]);
  return (
    <div className="min-h-dvh">
      <header className="border-b border-[var(--color-line)]">
        <div className="mx-auto flex max-w-[52rem] items-center justify-between gap-3 px-5 py-4 sm:px-8">
          <Logo href="/app" />
          <div className="flex items-center gap-1">
            {/* With no sets yet, /app only leads back here. */}
            {communities.length ? <Link href="/app?switch=1" className="btn btn-quiet btn-sm">My communities</Link> : null}
            {user ? <SignOutButton /> : null}
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-[52rem] px-5 py-12 sm:px-8 sm:py-16">
        {children}
        {user?.email ? (
          <p className="mt-12 break-words border-t border-[var(--color-line)] pt-5 text-sm text-[var(--color-muted)]">
            Signed in as <strong className="font-semibold text-[var(--color-ink)]">{user.email}</strong>. Not the account you meant? Sign out and use your other email.
          </p>
        ) : null}
      </main>
    </div>
  );
}
