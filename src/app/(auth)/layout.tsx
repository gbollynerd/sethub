import Link from "next/link";
import { Logo } from "@/components/brand";
import { CookieSettingsLink } from "@/components/consent/cookie-banner";
import { IconCake, IconCalendar, IconWallet } from "@/components/icons";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_1.05fr]">
      <div className="flex flex-col px-5 py-8 sm:px-10 lg:px-14">
        <header><Logo href="/" /></header>
        <main id="main" className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-md">{children}</div>
        </main>
        {/* Each link is at least 24px tall (WCAG 2.5.8) and wraps cleanly on phones. */}
        <footer className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-[var(--color-subtle)] lg:justify-start">
          <span className="inline-flex min-h-6 items-center">© {new Date().getFullYear()} SetHub</span>
          <Link href="/" className="inline-flex min-h-6 items-center hover:text-[var(--color-ink)]">Back to home</Link>
          <Link href="/privacy" className="inline-flex min-h-6 items-center hover:text-[var(--color-ink)]">Privacy</Link>
          <Link href="/terms" className="inline-flex min-h-6 items-center hover:text-[var(--color-ink)]">Terms</Link>
          <Link href="/cookies" className="inline-flex min-h-6 items-center hover:text-[var(--color-ink)]">Cookies</Link>
          <CookieSettingsLink className="inline-flex min-h-6 items-center hover:text-[var(--color-ink)]" />
        </footer>
      </div>

      {/* One clear headline, then three moments from inside a set (shown, not described). */}
      <aside className="relative hidden overflow-hidden bg-[var(--color-brand-deep)] lg:block">
        <div className="grain relative flex h-full flex-col justify-center p-12 xl:p-16">
          <div className="max-w-lg">
            <h2 className="font-display text-[2.6rem] font-semibold leading-[1.05] tracking-tight text-white text-balance">
              Your class, in one private place.
            </h2>
            <p className="mt-4 max-w-md text-[0.98rem] leading-relaxed text-white/80 text-pretty">
              One account for every school you attended. Only approved classmates get in, and every payment is on record.
            </p>

            <ul className="mt-10 space-y-3.5" aria-label="What happens in a set">
              <li className="w-[21rem] rounded-[var(--radius-lg)] bg-[var(--color-surface)] p-4 text-[var(--color-ink)] shadow-[0_18px_40px_-20px_rgba(0,0,0,0.5)]">
                <div className="flex items-center gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[var(--color-caution-soft)] text-[var(--color-caution-ink)]"><IconCake size={18} /></span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">A classmate&apos;s birthday is today</p>
                    <p className="text-xs text-[var(--color-muted)]">23 classmates signed her card</p>
                  </div>
                </div>
              </li>
              <li className="ml-12 w-[21rem] rounded-[var(--radius-lg)] bg-[var(--color-surface)] p-4 text-[var(--color-ink)] shadow-[0_18px_40px_-20px_rgba(0,0,0,0.5)]">
                <div className="flex items-center gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[var(--color-info-soft)] text-[var(--color-info-ink)]"><IconCalendar size={18} /></span>
                  <div className="min-w-0 flex-1">
                    <p className="whitespace-nowrap text-sm font-semibold">Reunion, Sat 12 Sept</p>
                    <p className="text-xs text-[var(--color-muted)]">64 going, 12 maybe</p>
                  </div>
                  <span className="flex -space-x-2" aria-hidden="true">
                    {["#0898A0", "#D9791C", "#6E6B8F", "#0F9D74"].map((c, i) => (
                      <span key={c} className="h-6 w-6 rounded-full border-2 border-white" style={{ background: c, zIndex: 4 - i }} />
                    ))}
                  </span>
                </div>
              </li>
              <li className="ml-4 w-[21rem] rounded-[var(--radius-lg)] bg-[var(--color-surface)] p-4 text-[var(--color-ink)] shadow-[0_18px_40px_-20px_rgba(0,0,0,0.5)]">
                <div className="flex items-center gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[var(--color-positive-soft)] text-[var(--color-positive-ink)]"><IconWallet size={18} /></span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">2026 dues</p>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[var(--color-surface-2)]">
                      <div className="h-full w-[78%] rounded-full bg-[var(--color-brand-strong)]" />
                    </div>
                    <p className="mt-1 text-xs text-[var(--color-muted)]">78% of the class has paid</p>
                  </div>
                </div>
              </li>
            </ul>

            <p className="mt-10 text-xs text-white/60">
              For secondary schools, universities, polytechnics and colleges of education.
            </p>
          </div>
        </div>
      </aside>
    </div>
  );
}
