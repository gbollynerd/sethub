import { pageMeta } from "@/lib/seo";
import Link from "next/link";
import { Reveal } from "@/components/reveal";
import { PageHero } from "@/components/site/page-hero";
import { Photo } from "@/components/site/photo";
import type { PhotoKey } from "@/lib/photos";
import {
  IconArrow, IconBell, IconBriefcase, IconCalendar, IconChat, IconCheck, IconCommunity, IconDepartment,
  IconDocument, IconDownload, IconFinance, IconHeart, IconCake, IconLock, IconMegaphone, IconPeople, IconPhoto,
  IconPoll, IconProject, IconQuiz, IconSchool, IconShield, IconTrophy, IconVote, IconWallet, IconWhatsapp,
} from "@/components/icons";

export const metadata = pageMeta({
  path: "/features",
  title: "Features",
  description: "Everything SetHub does for your class: directory, birthdays, events, elections, dues, projects and more.",
});

type Feature = { icon: (p: { size?: number }) => React.ReactElement; title: string; body: string };
type Group = { id: string; eyebrow: string; title: string; lead: string; photo?: PhotoKey; features: Feature[] };

const GROUPS: Group[] = [
  {
    id: "connect",
    eyebrow: "Connect",
    title: "Find and stay in touch with classmates",
    lead: "A private directory for your set, with profiles that members keep up to date themselves.",
    photo: "picnic",
    features: [
      { icon: IconPeople, title: "Class directory", body: "Search by name or nickname and filter by department, house, hostel, prefect role or occupation." },
      { icon: IconSchool, title: "School profiles", body: "House, hostel, class, clubs and prefect history for each member, shown only inside the set." },
      { icon: IconBriefcase, title: "Business directory", body: "Members can list their business so classmates can find and support it." },
      { icon: IconChat, title: "Channels", body: "Topic channels for the whole set, plus private channels for committees and departments." },
      { icon: IconWhatsapp, title: "WhatsApp sharing", body: "Share invite links and announcements to WhatsApp, and message a classmate directly from their profile." },
      { icon: IconLock, title: "Privacy controls", body: "Each member chooses who can see their phone number, birthday and location." },
    ],
  },
  {
    id: "celebrate",
    eyebrow: "Celebrate",
    title: "Birthdays, cards and set celebrations",
    lead: "Make sure important days are remembered by the whole class.",
    photo: "birthdayCake",
    features: [
      { icon: IconCake, title: "Birthdays", body: "See birthdays this week and this month. Members choose whether theirs is shown." },
      { icon: IconHeart, title: "Group greeting cards", body: "Send a card that the whole set can sign, then download it as an image." },
      { icon: IconCalendar, title: "Set celebrations", body: "Add yearly dates such as Founders' Day, with a countdown on everyone's dashboard." },
      { icon: IconPhoto, title: "Albums", body: "Shared photo albums for reunions and events." },
    ],
  },
  {
    id: "organise",
    eyebrow: "Organise",
    title: "Events, announcements and decisions",
    lead: "Plan activities and keep members informed.",
    photo: "dancing",
    features: [
      { icon: IconCalendar, title: "Events & RSVPs", body: "Create events with venues or online links and collect RSVPs." },
      { icon: IconCalendar, title: "Calendar", body: "One calendar for events, birthdays, elections and dues deadlines. Choose which layers you see." },
      { icon: IconMegaphone, title: "Announcements", body: "Official notices from your executives, with a button to share them to WhatsApp." },
      { icon: IconPoll, title: "Polls", body: "Ask the set a question, with single or multiple choice and optional anonymous voting." },
      { icon: IconQuiz, title: "Quizzes & trivia", body: "Create quizzes about your school days and see a leaderboard." },
      { icon: IconCommunity, title: "Groups & committees", body: "Groups with member lists and an optional private channel." },
    ],
  },
  {
    id: "govern",
    eyebrow: "Govern",
    title: "EXCO, elections and permissions",
    lead: "Clear roles and fair elections, with a record of what each administrator did.",
    photo: "contactDesk",
    features: [
      { icon: IconTrophy, title: "EXCO", body: "Positions, current officers and past administrations, with control over what members see." },
      { icon: IconShield, title: "Roles & permissions", body: "Choose exactly what each role can do. EXCO positions can grant a role automatically." },
      { icon: IconVote, title: "Elections", body: "Nominations, candidate review, secret ballots and a voting receipt for every voter." },
      { icon: IconDocument, title: "Audit log", body: "A record of approvals, expenses and permission changes, with who made them and when." },
      { icon: IconShield, title: "Moderation", body: "Members can report messages and cards, and administrators can review them." },
      { icon: IconDepartment, title: "Departments", body: "University sets can give each department its own channels, announcements, events and dues." },
    ],
  },
  {
    id: "money",
    eyebrow: "Money",
    title: "Dues, payments and expenses",
    lead: "One ledger that every member can see, with details kept for the people who manage finances.",
    photo: "duesNaira",
    features: [
      { icon: IconWallet, title: "Dues & levies", body: "Create dues for the whole set, one department or selected members, and send reminders." },
      { icon: IconFinance, title: "Payment records", body: "Members record their transfer and upload proof. The treasurer confirms or rejects it." },
      { icon: IconFinance, title: "Expenses", body: "Record spending with the vendor, category, receipt and approver." },
      { icon: IconDownload, title: "Reports & exports", body: "Monthly reports, a printable statement and CSV exports for audits and meetings." },
      { icon: IconProject, title: "School projects", body: "Plan projects for your school with budgets, milestones and updates. Other sets from the same school can join." },
    ],
  },
  {
    id: "everywhere",
    eyebrow: "On every device",
    title: "One account, every set",
    lead: "Use SetHub on your phone or computer, and switch between your sets at any time.",
    features: [
      { icon: IconSchool, title: "Multiple sets", body: "Belong to your secondary school, university and other sets with one account." },
      { icon: IconBell, title: "Notifications", body: "Get notified about birthdays, cards, events, elections, polls and dues, with quiet hours." },
      { icon: IconDownload, title: "Install as an app", body: "Add SetHub to your phone's home screen." },
      { icon: IconShield, title: "Verified sets", body: "Dues and fundraising unlock only after SetHub verifies the organisers." },
    ],
  },
];

export default function FeaturesPage() {
  return (
    <div>
      <PageHero
        eyebrow="Features"
        title="Everything your set needs in one place"
        lead="SetHub brings together the directory, celebrations, events, elections and finances that a graduating class needs."
      >
        <nav aria-label="Feature groups" className="flex flex-wrap gap-2">
          {GROUPS.map((g) => (
            <a key={g.id} href={`#${g.id}`} className="chip transition hover:border-[var(--color-ink)] hover:text-[var(--color-ink)]">{g.eyebrow}</a>
          ))}
        </nav>
      </PageHero>

      {GROUPS.map((g, gi) => (
        <section key={g.id} id={g.id} className={`scroll-mt-20 ${gi % 2 ? "border-y border-[var(--color-line)] bg-[var(--color-canvas-2)]" : ""}`}>
          <div className="mx-auto max-w-[76rem] px-5 py-20 sm:px-8 sm:py-24">
            <div className={`grid gap-12 ${g.photo ? "lg:grid-cols-[0.85fr_1.15fr] lg:items-start" : ""}`}>
              <Reveal className={g.photo ? "lg:sticky lg:top-24" : "max-w-2xl"}>
                <p className="t-eyebrow">{g.eyebrow}</p>
                <h2 className="t-h1 mt-3 text-balance">{g.title}</h2>
                <p className="t-lead mt-4 text-pretty">{g.lead}</p>
                {g.photo ? <Photo name={g.photo} className="mt-8 aspect-[4/3] shadow-[var(--shadow-card)]" sizes="(min-width: 1024px) 34vw, 100vw" /> : null}
              </Reveal>
              <div className="grid gap-4 sm:grid-cols-2">
                {g.features.map((f, i) => (
                  <Reveal key={f.title} delay={i * 50}>
                    <article className="card card-hover group h-full p-6">
                      <span className="grid h-11 w-11 place-items-center rounded-[var(--radius-md)] bg-[var(--color-brand-soft)] text-[var(--color-brand-dark)] transition-transform duration-500 group-hover:-rotate-6">
                        <f.icon size={21} />
                      </span>
                      <h3 className="t-h3 mt-4">{f.title}</h3>
                      <p className="mt-2 text-[0.93rem] leading-relaxed text-[var(--color-muted)]">{f.body}</p>
                    </article>
                  </Reveal>
                ))}
              </div>
            </div>
          </div>
        </section>
      ))}

      <section className="mx-auto max-w-[76rem] px-5 py-20 sm:px-8">
        <Reveal>
          <div className="card-brand grain relative overflow-hidden p-8 text-center sm:p-12">
            <h2 className="t-h1 relative text-white">Ready to bring your set together?</h2>
            <p className="relative mx-auto mt-4 max-w-xl text-white/85">Create a free account, find your school and invite your classmates.</p>
            <div className="relative mt-8 flex flex-wrap justify-center gap-3">
              <Link href="/signup" className="btn btn-lg group bg-white text-[var(--color-brand-fixed)] hover:bg-white/90">
                Get started <IconArrow size={18} className="transition-transform group-hover:translate-x-1" />
              </Link>
              <Link href="/faqs" className="btn btn-lg border border-white/40 text-white hover:bg-white/10">Read the FAQs</Link>
            </div>
            <ul className="relative mt-8 flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm text-white/85">
              {["Free to start", "Works on any phone", "Private to your set"].map((t) => (
                <li key={t} className="flex items-center gap-1.5"><IconCheck size={14} /> {t}</li>
              ))}
            </ul>
          </div>
        </Reveal>
      </section>
    </div>
  );
}
