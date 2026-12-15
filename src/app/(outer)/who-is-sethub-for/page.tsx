import Link from "next/link";
import { Reveal } from "@/components/reveal";
import { PageHero } from "@/components/site/page-hero";
import { Photo } from "@/components/site/photo";
import type { PhotoKey } from "@/lib/photos";
import { IconArrow, IconCheck } from "@/components/icons";

export const metadata = {
  title: "Who it's for",
  description: "SetHub is for graduating classes, old students associations, departments, EXCO members, treasurers and alumni.",
};

const AUDIENCES: Array<{ title: string; lead: string; points: string[]; photo?: PhotoKey; link: { href: string; label: string } }> = [
  {
    title: "Members",
    lead: "Alumni who want to reconnect with classmates and take part in their set.",
    points: [
      "Find classmates by name, house, hostel, department or occupation",
      "See upcoming birthdays and sign group cards",
      "RSVP to events and vote in elections and polls",
      "Pay dues and see how the money is spent",
      "Choose who can see your phone number, birthday and location",
    ],
    photo: "classmates",
    link: { href: "/features#connect", label: "See member features" },
  },
  {
    title: "EXCO members and administrators",
    lead: "The people who organise the set and keep it running.",
    points: [
      "Approve new members and manage invites",
      "Set up EXCO positions and keep a history of past administrations",
      "Give each role only the permissions it needs",
      "Run elections with nominations and secret ballots",
      "See a log of administrative actions",
    ],
    photo: "contactDesk",
    link: { href: "/features#govern", label: "See EXCO features" },
  },
  {
    title: "Treasurers and auditors",
    lead: "The people responsible for the set's money.",
    points: [
      "Create dues for the set, a department or selected members",
      "Confirm payments against the proof members upload",
      "Record expenses with receipts and approvers",
      "Export statements and CSV files for meetings and audits",
    ],
    photo: "duesNaira",
    link: { href: "/features#money", label: "See finance features" },
  },
];

/** The home page's "What kind of set are you?" links to each of these by id. */
const SET_TYPES: Array<{ id: string; title: string; lead: string; points: string[] }> = [
  {
    id: "secondary",
    title: "Secondary schools",
    lead: "One set for each year your class left school.",
    points: [
      "Houses and hostels on every profile, so classmates find each other the way they remember",
      "Prefect history: who held which post",
      "Committees for the reunion, welfare and gifts to the school",
      "School projects shared with other sets from the same school",
    ],
  },
  {
    id: "university",
    title: "Universities",
    lead: "One class, with a private space for every department.",
    points: [
      "Each department gets its own channels, announcements, events and dues",
      "Department admins can invite their own members",
      "Hostels on profiles, and set-wide channels open to the whole class",
      "Members can belong to more than one department",
    ],
  },
  {
    id: "polytechnic",
    title: "Polytechnics and colleges",
    lead: "For polytechnics, colleges of education and technical schools.",
    points: [
      "Departments with their own spaces, just like a university set",
      "Hostels on profiles",
      "Dues for the whole set or for one department",
    ],
  },
  {
    id: "association",
    title: "Old students associations",
    lead: "Several sets from the same school, working together.",
    points: [
      "Each graduating year keeps its own set, members and money",
      "School-wide projects that several sets contribute to",
      "One account for members who belong to more than one set",
    ],
  },
];

const GROUPS = [
  ["Graduating classes", "A set for each graduating year of a secondary school, university, polytechnic, technical school or college of education."],
  ["Old students associations", "Several sets from the same school can work together on school projects."],
  ["University departments", "Departments inside a set can have their own channels, announcements, events and dues."],
  ["Committees", "Groups for reunion planning, projects or welfare, with an optional private channel."],
];

export default function WhoIsSetHubForPage() {
  return (
    <div>
      <PageHero
        eyebrow="Who it's for"
        title="For everyone in your graduating class"
        lead="SetHub works for members who want to stay in touch, and for the people who organise the set and manage its money."
        photo="graduates"
      />

      <section className="mx-auto max-w-[76rem] px-5 py-20 sm:px-8">
        <Reveal className="max-w-2xl">
          <p className="t-eyebrow">Communities</p>
          <h2 className="t-h1 mt-3 text-balance">Built around how schools are organised</h2>
        </Reveal>
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {GROUPS.map(([t, d], i) => (
            <Reveal key={t} delay={i * 60}>
              <article className="card card-hover h-full p-6">
                <span className="font-display text-3xl text-[var(--color-brand-strong)]">0{i + 1}</span>
                <h3 className="t-h3 mt-3">{t}</h3>
                <p className="mt-2 text-[0.93rem] leading-relaxed text-[var(--color-muted)]">{d}</p>
              </article>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="border-t border-[var(--color-line)]">
        <div className="mx-auto max-w-[76rem] px-5 py-20 sm:px-8">
          <Reveal className="max-w-2xl">
            <p className="t-eyebrow">By type of school</p>
            <h2 className="t-h1 mt-3 text-balance">What kind of set are you?</h2>
          </Reveal>
          <div className="mt-10 grid gap-4 md:grid-cols-2">
            {SET_TYPES.map((t, i) => (
              <Reveal key={t.id} delay={i * 60}>
                <article id={t.id} className="card h-full scroll-mt-28 p-6">
                  <h3 className="t-h3">{t.title}</h3>
                  <p className="mt-1.5 text-[0.95rem] text-[var(--color-muted)]">{t.lead}</p>
                  <ul className="mt-4 space-y-2.5">
                    {t.points.map((p) => (
                      <li key={p} className="flex gap-3 text-[0.95rem] leading-relaxed">
                        <span className="mt-1 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[var(--color-brand-soft)] text-[var(--color-brand-dark)]"><IconCheck size={12} /></span>
                        {p}
                      </li>
                    ))}
                  </ul>
                </article>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {AUDIENCES.map((a, i) => (
        <section key={a.title} className={i % 2 === 0 ? "border-y border-[var(--color-line)] bg-[var(--color-canvas-2)]" : ""}>
          <div className={`mx-auto grid max-w-[76rem] items-center gap-12 px-5 py-20 sm:px-8 lg:grid-cols-2`}>
            <Reveal className={i % 2 ? "lg:order-2" : ""}>
              {a.photo ? <Photo name={a.photo} className="aspect-[4/3] shadow-[var(--shadow-card)]" sizes="(min-width: 1024px) 45vw, 100vw" /> : null}
            </Reveal>
            <Reveal delay={100}>
              <h2 className="t-h1 text-balance">{a.title}</h2>
              <p className="t-lead mt-4 text-pretty">{a.lead}</p>
              <ul className="mt-6 space-y-3">
                {a.points.map((p) => (
                  <li key={p} className="flex gap-3 text-[0.97rem] leading-relaxed">
                    <span className="mt-1 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[var(--color-brand-soft)] text-[var(--color-brand-dark)]"><IconCheck size={12} /></span>
                    {p}
                  </li>
                ))}
              </ul>
              <Link href={a.link.href} className="btn btn-ghost group mt-8">
                {a.link.label} <IconArrow size={16} className="transition-transform group-hover:translate-x-1" />
              </Link>
            </Reveal>
          </div>
        </section>
      ))}

      <section className="mx-auto max-w-[76rem] px-5 py-20 text-center sm:px-8">
        <Reveal>
          <h2 className="t-h1 text-balance">Find your set</h2>
          <p className="t-lead mx-auto mt-4 max-w-xl">Search for your school and graduating year. If your set doesn&apos;t exist yet, you can create it.</p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link href="/signup" className="btn btn-primary btn-lg">Find your set</Link>
            <Link href="/talk-to-sales" className="btn btn-ghost btn-lg">Talk to us</Link>
          </div>
        </Reveal>
      </section>
    </div>
  );
}
