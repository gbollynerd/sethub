import { pageMeta } from "@/lib/seo";
import Link from "next/link";
import { Reveal } from "@/components/reveal";
import { PageHero } from "@/components/site/page-hero";
import { Photo } from "@/components/site/photo";
import { IconArrow, IconCheck, IconClose } from "@/components/icons";

export const metadata = pageMeta({
  path: "/why-sethub",
  title: "Why SetHub",
  description: "Why graduating classes use SetHub alongside their WhatsApp group.",
});

const REASONS = [
  { title: "Your classmates in one directory", body: "Group chats don't show who is in the class, where they live or what they do. SetHub gives every set a searchable directory that members keep up to date." },
  { title: "Important dates aren't missed", body: "Birthdays, events, elections and dues deadlines appear in one calendar and on each member's dashboard." },
  { title: "Money is recorded and visible", body: "Every payment and expense goes into one ledger. Members see the balance. Treasurers keep the receipts and confirmations." },
  { title: "Records stay when leaders change", body: "EXCO history, documents, decisions and finances stay with the set, so a new administration starts with everything the last one had." },
  { title: "Elections members can trust", body: "Secret ballots, eligibility rules and a receipt for every voter." },
  { title: "Private by default", body: "Only approved members can see inside a set, and each member controls what personal details others can see." },
];

const COMPARE: Array<[string, boolean, boolean]> = [
  ["Group conversation", true, true],
  ["Searchable member directory", false, true],
  ["Birthday reminders and group cards", false, true],
  ["Events with RSVPs and a calendar", false, true],
  ["Secret-ballot elections", false, true],
  ["Dues tracking and a shared ledger", false, true],
  ["EXCO history and roles", false, true],
  ["Records that stay after handover", false, true],
];

export default function WhySetHubPage() {
  return (
    <div>
      <PageHero
        eyebrow="Why SetHub"
        title="More than a group chat"
        lead="Most classes stay in touch on WhatsApp. SetHub adds the directory, calendar, elections and finance records that a group chat can't keep."
        photo="friendsMural"
      >
        <div className="flex flex-wrap gap-3">
          <Link href="/signup" className="btn btn-primary btn-lg">Get started</Link>
          <Link href="/features" className="btn btn-ghost btn-lg">See all features</Link>
        </div>
      </PageHero>

      <section className="mx-auto max-w-[76rem] px-5 py-20 sm:px-8">
        <Reveal className="max-w-2xl">
          <p className="t-eyebrow">Reasons</p>
          <h2 className="t-h1 mt-3 text-balance">Why classes use SetHub</h2>
        </Reveal>
        <div className="mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {REASONS.map((r, i) => (
            <Reveal key={r.title} delay={i * 50}>
              <article className="card card-hover h-full p-6">
                <span className="font-display text-3xl text-[var(--color-brand-strong)]">0{i + 1}</span>
                <h3 className="t-h3 mt-3">{r.title}</h3>
                <p className="mt-2 text-[0.93rem] leading-relaxed text-[var(--color-muted)]">{r.body}</p>
              </article>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="border-y border-[var(--color-line)] bg-[var(--color-canvas-2)]">
        <div className="mx-auto grid max-w-[76rem] items-center gap-12 px-5 py-20 sm:px-8 lg:grid-cols-[1fr_1.1fr]">
          <Reveal>
            <p className="t-eyebrow">Comparison</p>
            <h2 className="t-h1 mt-3 text-balance">Group chat and SetHub</h2>
            <p className="t-lead mt-4">You don&apos;t need to leave your WhatsApp group. Use it for conversation and SetHub for everything that needs a record.</p>
            <Photo name="messagingPhone" className="mt-8 aspect-[4/3] shadow-[var(--shadow-card)]" sizes="(min-width: 1024px) 40vw, 100vw" />
          </Reveal>
          <Reveal delay={100}>
            <div className="card overflow-hidden">
              <table className="w-full text-left text-[0.95rem]">
                <caption className="sr-only">What a group chat and SetHub each provide</caption>
                <thead className="bg-[var(--color-canvas-2)] text-[0.8rem] uppercase tracking-wide text-[var(--color-muted)]">
                  <tr><th scope="col" className="px-5 py-3 font-semibold">Feature</th><th scope="col" className="px-4 py-3 text-center font-semibold">Group chat</th><th scope="col" className="px-4 py-3 text-center font-semibold">SetHub</th></tr>
                </thead>
                <tbody>
                  {COMPARE.map(([label, chat, hub]) => (
                    <tr key={label} className="border-t border-[var(--color-line)]">
                      <th scope="row" className="px-5 py-3.5 font-medium">{label}</th>
                      {[chat, hub].map((v, i) => (
                        <td key={i} className="px-4 py-3.5 text-center">
                          {v ? <span className="inline-grid h-6 w-6 place-items-center rounded-full bg-[var(--color-brand-soft)] text-[var(--color-brand-dark)]"><IconCheck size={13} /><span className="sr-only">Yes</span></span>
                             : <span className="inline-grid h-6 w-6 place-items-center text-[var(--color-subtle)]"><IconClose size={13} /><span className="sr-only">No</span></span>}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Reveal>
        </div>
      </section>

      <section className="mx-auto max-w-[76rem] px-5 py-20 sm:px-8">
        <Reveal>
          <div className="relative overflow-hidden rounded-[var(--radius-xl)]">
            <Photo name="dancing" rounded="" className="absolute inset-0 h-full w-full" sizes="100vw" />
            <div className="absolute inset-0 bg-[rgba(4,40,44,0.78)]" />
            <div className="relative max-w-xl p-8 sm:p-12">
              <h2 className="t-h1 text-white text-balance">Start your set today</h2>
              <p className="mt-4 text-white/85">It&apos;s free to create a set and invite your classmates.</p>
              <Link href="/signup" className="btn btn-lg group mt-8 bg-white text-[var(--color-brand-fixed)] hover:bg-white/90">
                Get started <IconArrow size={18} className="transition-transform group-hover:translate-x-1" />
              </Link>
            </div>
          </div>
        </Reveal>
      </section>
    </div>
  );
}
