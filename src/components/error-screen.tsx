"use client";

import Link from "next/link";
import { useEffect } from "react";

/** What people see when a page fails: what happened, a retry, and a way back. */
export function ErrorScreen({
  error,
  reset,
  home,
  homeLabel,
}: {
  error: Error & { digest?: string };
  reset: () => void;
  home: string;
  homeLabel: string;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <section role="alert" className="mx-auto grid min-h-[60dvh] w-full max-w-xl place-items-center px-5 py-12 text-center">
      <div>
        <h1 className="t-h2 text-balance">Something went wrong on this page</h1>
        <p className="t-lead mt-3 text-pretty">
          It&apos;s a problem on our side, not something you did. Try again, and if it keeps happening, come back in a few minutes.
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <button type="button" onClick={reset} className="btn btn-primary">Try again</button>
          <Link href={home} className="btn btn-ghost">{homeLabel}</Link>
        </div>
        {error.digest ? (
          <p className="mt-6 text-xs text-[var(--color-subtle)]">If you report this, include the code {error.digest}.</p>
        ) : null}
      </div>
    </section>
  );
}
