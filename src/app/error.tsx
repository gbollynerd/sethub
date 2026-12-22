"use client";

import { Logo } from "@/components/brand";
import { ErrorScreen } from "@/components/error-screen";

export default function RootError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="min-h-dvh bg-[var(--color-canvas)]">
      <header className="mx-auto flex max-w-[76rem] items-center px-5 py-6 sm:px-8"><Logo href="/" /></header>
      <main id="main"><ErrorScreen error={error} reset={reset} home="/app" homeLabel="Back to my sets" /></main>
    </div>
  );
}
