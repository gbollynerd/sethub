import Link from "next/link";
import { Logo } from "@/components/brand";
import { CookieSettingsLink } from "@/components/consent/cookie-banner";
import { SITE } from "@/lib/site";

const COLUMNS: Array<{ title: string; links: Array<[string, string]> }> = [
  {
    title: "Product",
    links: [
      ["Features", "/features"],
      ["Who it's for", "/who-is-sethub-for"],
      ["Why SetHub", "/why-sethub"],
      ["FAQs", "/faqs"],
    ],
  },
  {
    title: "Company",
    links: [
      ["About", "/about"],
      ["Why we're building it", "/why-building-sethub"],
      ["Talk to us", "/talk-to-sales"],
    ],
  },
  {
    title: "Legal",
    links: [
      ["Privacy policy", "/privacy"],
      ["Terms of use", "/terms"],
      ["Cookie policy", "/cookies"],
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="border-t border-[var(--color-line)] bg-[var(--color-canvas-2)]">
      <div className="mx-auto grid max-w-[76rem] gap-10 px-5 py-14 sm:px-8 lg:grid-cols-[1.4fr_repeat(3,1fr)]">
        <div>
          <Logo href="/" />
          <p className="mt-3 max-w-xs text-sm leading-relaxed text-[var(--color-muted)]">
            The private home for your school set: classmates, events, elections and dues in one place.
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Link href="/signup" className="btn btn-primary btn-sm">Create your set</Link>
            <Link href="/login" className="btn btn-ghost btn-sm">Sign in</Link>
          </div>
        </div>
        {COLUMNS.map((c) => (
          <nav key={c.title} aria-label={c.title}>
            <p className="text-[0.72rem] font-bold uppercase tracking-[0.14em] text-[var(--color-subtle)]">{c.title}</p>
            <ul className="mt-3 space-y-2.5 text-sm">
              {c.links.map(([label, href]) => (
                <li key={href}>
                  <Link href={href} className="text-[var(--color-ink-2)] transition hover:text-[var(--color-brand-dark)]">{label}</Link>
                </li>
              ))}
              {c.title === "Legal" ? (
                <li>
                  <CookieSettingsLink className="text-[var(--color-ink-2)] transition hover:text-[var(--color-brand-dark)]" />
                </li>
              ) : null}
            </ul>
          </nav>
        ))}
      </div>
      <div className="border-t border-[var(--color-line)]">
        <div className="mx-auto flex max-w-[76rem] flex-col gap-2 px-5 py-5 text-xs text-[var(--color-subtle)] sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <p>© {new Date().getFullYear()} {SITE.legalName}.</p>
          <p>
            Questions? <a href={`mailto:${SITE.emails.hello}`} className="hover:text-[var(--color-ink)]">{SITE.emails.hello}</a>
          </p>
        </div>
      </div>
    </footer>
  );
}
