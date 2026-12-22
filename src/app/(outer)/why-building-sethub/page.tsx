import { pageMeta } from "@/lib/seo";
import Link from "next/link";
import { Reveal } from "@/components/reveal";
import { PageHero } from "@/components/site/page-hero";
import { Photo } from "@/components/site/photo";

export const metadata = pageMeta({
  path: "/why-building-sethub",
  title: "Why we're building SetHub",
  description: "The problems SetHub is designed to solve for alumni associations.",
});

const PROBLEMS = [
  ["Records get lost", "Photos, minutes, constitutions and financial records are often kept on personal phones and lost when people change devices or leave."],
  ["Handovers are hard", "When a new EXCO takes office, it often starts without the information the previous one had."],
  ["Money questions are common", "Members want to know how dues are spent. Without a shared record, treasurers answer the same questions repeatedly."],
  ["Classmates drift apart", "Group chats don't show who is in the class or how to reach them, so people lose touch."],
];

export default function WhyBuildingSetHubPage() {
  return (
    <div>
      <PageHero
        eyebrow="Why we're building SetHub"
        title="Alumni associations need better tools"
        lead="School sets do a lot: reunions, welfare, elections, dues and school projects. Most of this is still organised through group chats and spreadsheets."
        photo="friendsMural"
      />
      <section className="mx-auto max-w-[76rem] px-5 py-20 sm:px-8">
        <Reveal><h2 className="t-h1">The problems</h2></Reveal>
        <div className="mt-10 grid gap-4 md:grid-cols-2">
          {PROBLEMS.map(([t, d], i) => (
            <Reveal key={t} delay={i * 60}>
              <article className="card h-full p-6">
                <h3 className="t-h3">{t}</h3>
                <p className="mt-2 text-[0.95rem] leading-relaxed text-[var(--color-muted)]">{d}</p>
              </article>
            </Reveal>
          ))}
        </div>
      </section>
      <section className="border-y border-[var(--color-line)] bg-[var(--color-canvas-2)]">
        <div className="mx-auto grid max-w-[76rem] items-center gap-12 px-5 py-20 sm:px-8 lg:grid-cols-2">
          <Reveal>
            <Photo name="picnic" className="aspect-[4/3] shadow-[var(--shadow-card)]" sizes="(min-width: 1024px) 45vw, 100vw" />
          </Reveal>
          <Reveal delay={80}>
            <h2 className="t-h1">Our goal</h2>
            <p className="t-lead mt-4">
              We want every set to have one private place for its members, events, decisions and money, with records
              that stay with the set from one EXCO to the next.
            </p>
            <p className="mt-4 text-[var(--color-muted)]">
              Organised alumni groups help their members and their schools. SetHub is built to make that easier.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/signup" className="btn btn-primary">Get started</Link>
              <Link href="/features" className="btn btn-ghost">See features</Link>
            </div>
          </Reveal>
        </div>
      </section>
    </div>
  );
}
