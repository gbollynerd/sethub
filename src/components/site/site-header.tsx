"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Logo } from "@/components/brand";
import { IconClose, IconMenu } from "@/components/icons";
import { createClient } from "@/lib/supabase/client";

export const SITE_NAV = [
  { label: "Features", href: "/features" },
  { label: "Who it's for", href: "/who-is-sethub-for" },
  { label: "Why SetHub", href: "/why-sethub" },
  { label: "About", href: "/about" },
  { label: "FAQs", href: "/faqs" },
];

/**
 * The one header for every public page. Same container, spacing and
 * breakpoints everywhere, a current-page underline, a shadow once you scroll,
 * and a full menu on phones.
 */
export function SiteHeader() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  // Signed-in visitors get one way back into the app instead of Sign in / Get started.
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getSession().then(({ data }) => setSignedIn(Boolean(data.session)));
    const { data } = supabase.auth.onAuthStateChange((_e, session) => setSignedIn(Boolean(session)));
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <header
      className={`sticky top-0 z-50 border-b transition-[background-color,border-color,box-shadow] duration-300 ${
        scrolled || open
          ? "border-[var(--color-line)] bg-[var(--color-canvas)]/92 shadow-[0_8px_24px_-20px_rgba(27,27,47,0.35)] backdrop-blur-md"
          : "border-transparent bg-[var(--color-canvas)]/70 backdrop-blur-sm"
      }`}
    >
      <div className="mx-auto flex h-[4.5rem] max-w-[76rem] items-center gap-3 px-4 sm:gap-6 sm:px-8">
        <Logo href="/" />
        <nav aria-label="Main" className="ml-auto hidden items-center gap-6 text-[0.9375rem] font-medium leading-[1.625rem] text-[var(--color-ink-2)] lg:flex xl:gap-8">
          {SITE_NAV.map((l) => {
            const active = pathname === l.href;
            return (
              <Link
                key={l.href}
                href={l.href}
                aria-current={active ? "page" : undefined}
                className={`nav-link transition-colors hover:text-[var(--color-ink)] ${active ? "text-[var(--color-ink)]" : ""}`}
              >
                {l.label}
              </Link>
            );
          })}
        </nav>
        <div className="ml-auto flex items-center gap-1.5 sm:gap-2 lg:ml-4">
          {signedIn ? (
            <Link href="/app" className="btn btn-primary btn-sm nav-btn">Open SetHub</Link>
          ) : (
            <>
              <Link href="/login" className="btn btn-quiet btn-sm nav-btn hidden sm:inline-flex">Sign in</Link>
              <Link href="/signup" className="btn btn-primary btn-sm nav-btn">Find your set</Link>
            </>
          )}
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="btn btn-quiet btn-icon lg:hidden!"
            aria-expanded={open}
            aria-controls="site-menu"
            aria-label={open ? "Close menu" : "Open menu"}
          >
            {open ? <IconClose size={20} /> : <IconMenu size={20} />}
          </button>
        </div>
      </div>

      {open ? (
        <div id="site-menu" className="animate-fade border-t border-[var(--color-line)] bg-[var(--color-canvas)] lg:hidden">
          <nav aria-label="Main" className="mx-auto grid max-w-[76rem] grid-cols-1 gap-x-4 px-5 py-4 sm:grid-cols-2 sm:px-8">
            {SITE_NAV.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                aria-current={pathname === l.href ? "page" : undefined}
                className={`rounded-[var(--radius-sm)] flex min-h-12 items-center px-3 py-3 text-[1.0625rem] font-semibold transition hover:bg-[var(--color-surface)] ${
                  pathname === l.href ? "text-[var(--color-brand-dark)]" : "text-[var(--color-ink)]"
                }`}
              >
                {l.label}
              </Link>
            ))}
            <div className="col-span-full mt-3 grid grid-cols-2 gap-2 border-t border-[var(--color-line)] pt-4">
              {signedIn ? (
                <Link href="/app" className="btn btn-primary col-span-2">Open SetHub</Link>
              ) : (
                <>
                  <Link href="/login" className="btn btn-ghost">Sign in</Link>
                  <Link href="/signup" className="btn btn-primary">Find your set</Link>
                </>
              )}
            </div>
          </nav>
        </div>
      ) : null}
    </header>
  );
}
