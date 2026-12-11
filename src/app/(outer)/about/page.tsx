import Link from "next/link";
import { Reveal } from "@/components/reveal";
import { PageHero } from "@/components/site/page-hero";
import { Photo } from "@/components/site/photo";
import { PHOTOS } from "@/lib/photos";
import { SITE } from "@/lib/site";

export const metadata = {
  title: "About",
  description: "What SetHub is, who builds it and how to contact us.",
};

const VALUES = [
  ["Private by default", "A set is visible only to its approved members. We don't sell data or show ads."],
  ["Clear records", "Money, elections and administrative changes are recorded so members can check them."],
  ["Built for how schools work", "Sets, houses, hostels, departments and EXCOs are part of the product, not workarounds."],
];

export default function AboutPage() {
  return (
    <div>
      <PageHero
        eyebrow="About SetHub"
        title="A private home for every graduating class"
        lead="SetHub helps alumni find classmates, celebrate each other, organise events, run elections and manage dues in one place."
        photo="graduates"
      />

      <section className="mx-auto grid max-w-[76rem] gap-12 px-5 py-20 sm:px-8 lg:grid-cols-[0.9fr_1.1fr]">
        <Reveal>
          <h2 className="t-h1 text-balance">What we do</h2>
        </Reveal>
        <Reveal delay={80} className="space-y-5 text-[1.02rem] leading-relaxed text-[var(--color-ink-2)]">
          <p>
            Many school sets stay in touch through group chats. Over time, member details, photos, minutes and
            payment records end up spread across different phones, and they are often lost when the EXCO changes.
          </p>
          <p>
            SetHub gives each set a private workspace. Members keep their own profiles up to date. Executives manage
            roles, elections and finances. Everything stays with the set when new leaders take over.
          </p>
          <p>
            One account works for every school you attended, so you can belong to your secondary school set and your
            university set at the same time.
          </p>
        </Reveal>
      </section>

      <section className="border-y border-[var(--color-line)] bg-[var(--color-canvas-2)]">
        <div className="mx-auto max-w-[76rem] px-5 py-20 sm:px-8">
          <Reveal><h2 className="t-h1">What we care about</h2></Reveal>
          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {VALUES.map(([t, d], i) => (
              <Reveal key={t} delay={i * 60}>
                <article className="card h-full p-6">
                  <h3 className="t-h3">{t}</h3>
                  <p className="mt-2 text-[0.95rem] leading-relaxed text-[var(--color-muted)]">{d}</p>
                </article>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-[76rem] items-center gap-12 px-5 py-20 sm:px-8 lg:grid-cols-2">
        <Reveal>
          <Photo name="meeting" className="aspect-[4/3] shadow-[var(--shadow-card)]" sizes="(min-width: 1024px) 45vw, 100vw" />
        </Reveal>
        <Reveal delay={80}>
          <h2 className="t-h1">Contact us</h2>
          <p className="t-lead mt-4">Questions, feedback or help setting up your association.</p>
          <dl className="mt-6 space-y-3 text-[0.97rem]">
            <div><dt className="font-semibold">General</dt><dd><a className="link" href={`mailto:${SITE.emails.hello}`}>{SITE.emails.hello}</a></dd></div>
            <div><dt className="font-semibold">Associations and schools</dt><dd><a className="link" href={`mailto:${SITE.emails.sales}`}>{SITE.emails.sales}</a></dd></div>
            <div><dt className="font-semibold">Privacy</dt><dd><a className="link" href={`mailto:${SITE.emails.privacy}`}>{SITE.emails.privacy}</a></dd></div>
          </dl>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/why-building-sethub" className="btn btn-primary">Why we&apos;re building it</Link>
            <Link href="/faqs" className="btn btn-ghost">Read the FAQs</Link>
          </div>
        </Reveal>
      </section>

      <section className="mx-auto max-w-[76rem] px-5 pb-16 sm:px-8">
        <details className="card p-5 text-sm text-[var(--color-muted)]">
          <summary className="cursor-pointer font-semibold text-[var(--color-ink)]">Photo credits</summary>
          <p className="mt-3">Photos on this site are from Unsplash and are used under the Unsplash License.</p>
          <ul className="mt-3 grid gap-1.5 sm:grid-cols-2">
            {Object.values(PHOTOS).map((p) => (
              <li key={p.id}>
                <a className="link" href={p.page} target="_blank" rel="noopener noreferrer">{p.alt}</a> by{" "}
                <a className="link" href={`https://unsplash.com/@${p.handle}`} target="_blank" rel="noopener noreferrer">{p.by}</a>
              </li>
            ))}
          </ul>
        </details>
      </section>
    </div>
  );
}
