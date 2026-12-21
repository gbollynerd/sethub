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

function InstagramIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="3" y="3" width="18" height="18" rx="5.5" />
      <circle cx="12" cy="12" r="4.2" />
      <circle cx="17.3" cy="6.7" r="1.1" fill="currentColor" stroke="none" />
    </svg>
  );
}

function LinkedInIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="3" y="3" width="18" height="18" rx="4" />
      <path d="M8 10.5V16.5" strokeLinecap="round" />
      <circle cx="8" cy="7.6" r="1.1" fill="currentColor" stroke="none" />
      <path d="M11.5 16.5V10.5M11.5 13.2C11.5 11.6 12.6 10.4 14.1 10.4C15.6 10.4 16.5 11.4 16.5 13.1V16.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const SOCIAL_LINK =
  "t-small inline-flex min-h-11 items-center gap-2.5 font-semibold text-[var(--color-ink-2)] transition hover:text-[var(--color-brand-dark)]";

export function SiteFooter() {
  return (
    <footer className="border-t border-[var(--color-line)] bg-[var(--color-canvas-2)]">
      <div className="mx-auto grid max-w-[76rem] gap-10 px-5 py-14 sm:px-8 lg:grid-cols-[1.4fr_repeat(3,1fr)]">
        <div>
          <Logo href="/" />
          <p className="t-small mt-3 max-w-xs text-[var(--color-muted)]">
            The private home for your school set: classmates, events, elections and dues in one place.
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Link href="/signup" className="btn btn-primary btn-sm">Create your set</Link>
            <Link href="/login" className="btn btn-ghost btn-sm">Sign in</Link>
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-1">
            <a href={SITE.social.instagram.url} target="_blank" rel="noopener noreferrer" className={SOCIAL_LINK}>
              <InstagramIcon />
              <span>
                <span className="sr-only">SetHub on Instagram: </span>
                {SITE.social.instagram.handle}
              </span>
            </a>
            <a href={SITE.social.linkedin.url} target="_blank" rel="noopener noreferrer" className={SOCIAL_LINK}>
              <LinkedInIcon />
              <span>
                <span className="sr-only">SetHub on </span>
                LinkedIn
              </span>
            </a>
          </div>
        </div>
        {COLUMNS.map((c) => (
          <nav key={c.title} aria-label={c.title}>
            <p className="text-[0.72rem] font-semibold uppercase tracking-[0.14em] text-[var(--color-subtle)]">{c.title}</p>
            <ul className="t-small mt-3 space-y-2">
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
        <div className="mx-auto flex max-w-[76rem] flex-col gap-2 px-5 py-5 text-sm text-[var(--color-subtle)] sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <p>© {new Date().getFullYear()} {SITE.legalName}.</p>
          <p>
            Questions? <a href={`mailto:${SITE.emails.hello}`} className="hover:text-[var(--color-ink)]">{SITE.emails.hello}</a>
          </p>
        </div>
      </div>
    </footer>
  );
}
