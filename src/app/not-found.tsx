"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Logo } from "@/components/brand";
import { IconArrow } from "@/components/icons";

/**
 * Missing pages. Inside a set it points back to that set; anywhere else it
 * offers the home page and the member's sets. No auto-redirect: people may
 * want to read the address they typed.
 */
export default function NotFound() {
  const pathname = usePathname() ?? "";
  // This page is built ahead of time without an address, so show it once loaded.
  const [shown, setShown] = useState("");
  useEffect(() => setShown(pathname), [pathname]);
  const setMatch = shown.match(/^\/s\/([0-9a-f-]{36})/i);
  const setHome = setMatch ? `/s/${setMatch[1]}` : null;

  return (
    <main className="grid min-h-dvh grid-rows-[auto_1fr_auto] bg-[var(--color-canvas)] px-5 py-6 sm:px-8 sm:py-8">
      <header className="mx-auto flex w-full max-w-[76rem] items-center">
        <Logo href="/" />
      </header>

      <section className="mx-auto grid w-full max-w-xl place-items-center py-10 text-center">
        <div>
          <p className="font-display text-7xl font-semibold tracking-[-0.06em] text-[var(--color-brand-deep)]" aria-hidden="true">
            404
          </p>
          <h1 className="t-h1 mt-4 text-balance">
            {setHome ? "That page isn’t in your set." : "We couldn’t find that page."}
          </h1>
          <p className="t-lead mt-4 text-pretty">
            {setHome
              ? "It may have been removed, or the link is out of date. Everything else in your set is where you left it."
              : "The link may be out of date, or the address may have a typo. Check it, or head back to somewhere familiar."}
          </p>
          <code className="mt-4 inline-block max-w-full truncate rounded-[var(--radius-sm)] bg-[var(--color-surface)] px-2.5 py-1 text-xs text-[var(--color-muted)]">
            {shown || "\u00a0"}
          </code>

          <div className="mt-8 flex flex-wrap justify-center gap-3">
            {setHome ? (
              <>
                <Link href={setHome} className="btn btn-primary btn-lg">
                  Back to your set <IconArrow size={18} />
                </Link>
                <Link href="/app" className="btn btn-ghost btn-lg">All your sets</Link>
              </>
            ) : (
              <>
                <Link href="/" className="btn btn-primary btn-lg">
                  Go to the home page <IconArrow size={18} />
                </Link>
                <Link href="/app" className="btn btn-ghost btn-lg">Your sets</Link>
              </>
            )}
          </div>
        </div>
      </section>

      <footer className="mx-auto w-full max-w-[76rem] text-center text-xs text-[var(--color-subtle)]">
        SetHub brings every school community together.
      </footer>
    </main>
  );
}
