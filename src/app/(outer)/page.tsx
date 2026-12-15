import Link from "next/link";
import { LogoMark } from "@/components/brand";
import { Reveal } from "@/components/reveal";
import { Photo } from "@/components/site/photo";
import { SchoolSearch } from "@/components/site/school-search";
import {
  IconArrow, IconCalendar, IconChat, IconCheck, IconDepartment, IconFinance, IconHeart, IconCake,
  IconPeople, IconProject, IconResources, IconShield, IconVote, IconWhatsapp, IconQuiz, IconSchool, IconWallet,
} from "@/components/icons";

export const metadata = {
  title: { absolute: "SetHub — the private home for your school set" },
  description:
    "Find classmates, celebrate birthdays, plan reunions, run fair elections and keep dues transparent. One account for every school you attended.",
};


const MORE = [
  { icon: IconChat, title: "Channels & committees", body: "Topic channels, private committee rooms and pinned decisions." },
  { icon: IconVote, title: "Elections & polls", body: "Nominations, secret ballots and a receipt for every voter." },
  { icon: IconShield, title: "EXCO & roles", body: "Give each officer exactly the access their role needs." },
  { icon: IconProject, title: "School projects", body: "Plan and track projects your set takes on for the school." },
  { icon: IconResources, title: "Albums & documents", body: "Photos, minutes and the constitution in one shared library." },
  { icon: IconQuiz, title: "Quizzes & trivia", body: "Quizzes about your school days, with a leaderboard." },
];

/** "What kind of set are you?" Each goes to its part of Who it's for. */
const SET_TYPES = [
  { id: "secondary", title: "Secondary school", body: "Houses, hostels, prefects and the class you left with.", icon: IconSchool },
  { id: "university", title: "University", body: "One class, with a private space for every department.", icon: IconDepartment },
  { id: "polytechnic", title: "Polytechnic or college", body: "Departments and hostels, for polytechnics and colleges of education.", icon: IconProject },
  { id: "association", title: "Old students association", body: "Several sets from one school, working on projects together.", icon: IconPeople },
];

/** "Where does your set's money go?" True of the product today. */
const MONEY_STEPS = [
  { title: "Your set's own account", body: "The treasurer adds the bank account or payment link your set already uses. Dues are paid straight into it." },
  { title: "Members pay and upload proof", body: "Each member pays as usual, then records the payment in SetHub with a receipt or screenshot." },
  { title: "The treasurer confirms it", body: "Nothing counts until the treasurer checks it against the account. Every expense is recorded with who approved it." },
  { title: "Everyone sees the same ledger", body: "Every member sees the balance and the ledger. Who paid and the receipts stay with the finance team." },
];

const FLOW = [
  { step: "1", title: "Find your school", body: "Search the directory. If your school isn't listed yet, recommend it." },
  { step: "2", title: "Join or create your set", body: "Pick your graduating year. Join your class, or create it if it doesn't exist yet." },
  { step: "3", title: "Invite your classmates", body: "Share your invite link in the class WhatsApp group." },
  { step: "4", title: "Run your set", body: "Elect your EXCO, plan events and record dues and expenses." },
];

function Check({ children }: { children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-3">
      <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[var(--color-brand-soft)] text-[var(--color-brand-dark)]">
        <IconCheck size={12} />
      </span>
      <span className="text-[0.95rem] leading-relaxed text-[var(--color-ink-2)]">{children}</span>
    </li>
  );
}

function FeatureRow({
  eyebrow, title, body, points, visual, flip = false, href, linkLabel,
}: {
  eyebrow: string; title: string; body: string; points: string[]; visual: React.ReactNode; flip?: boolean; href?: string;
  /** Says where the link goes, so a screen reader's list of links makes sense on its own. */
  linkLabel?: string;
}) {
  return (
    <div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-16">
      <Reveal className={flip ? "lg:order-2" : ""}>{visual}</Reveal>
      <Reveal delay={90} className={flip ? "lg:order-1" : ""}>
        <p className="t-eyebrow">{eyebrow}</p>
        <h3 className="t-h1 mt-3 text-balance">{title}</h3>
        <p className="t-lead mt-4 text-pretty">{body}</p>
        <ul className="mt-6 space-y-3">{points.map((p) => <Check key={p}>{p}</Check>)}</ul>
        {href ? (
          <Link href={href} className="group mt-7 inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--color-brand-dark)]">
            {linkLabel ?? "See how it works"} <IconArrow size={15} className="transition-transform group-hover:translate-x-1" />
          </Link>
        ) : null}
      </Reveal>
    </div>
  );
}

function FloatCard({ className = "", children, style }: { className?: string; children: React.ReactNode; style?: React.CSSProperties }) {
  return (
    <div className={`absolute rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-surface)]/95 p-3.5 shadow-[var(--shadow-lift)] backdrop-blur ${className}`} style={style}>
      {children}
    </div>
  );
}

export default function LandingPage() {
  const title = ["Your", "whole", "class,"];
  return (
    <div>
      {/* ── Hero ────────────────────────────────────────────────────────── */}
      <section className="relative overflow-hidden">
        <div className="dot-grid pointer-events-none absolute inset-0 opacity-60 [mask-image:radial-gradient(ellipse_at_top_left,black,transparent_65%)]" />

        <div className="relative mx-auto grid max-w-[76rem] items-center gap-14 px-5 pb-20 pt-12 sm:px-8 sm:pt-16 lg:grid-cols-[1.02fr_0.98fr] lg:pb-28">
          <div>
            {/* The headline leads. Who it's for lives in the sentence below, not in a
                label above it (Unvibe: no eyebrow text, no ambient motion). */}
            <h1 className="t-hero text-balance">
              <span className="words">
                {title.map((w, i) => (
                  <span key={w} style={{ animationDelay: `${0.08 + i * 0.09}s` }}>{w}&nbsp;</span>
                ))}
              </span>
              <span className="scribble text-[var(--color-brand-strong)]">
                back together.
                <svg viewBox="0 0 260 14" preserveAspectRatio="none" aria-hidden="true">
                  <path d="M3 9C55 3 110 2 160 5c38 2 70 5 95 3" stroke="var(--color-gold)" strokeWidth="5" strokeLinecap="round" fill="none" />
                </svg>
              </span>
            </h1>
            <p className="t-lead mt-7 max-w-xl text-pretty animate-rise" style={{ animationDelay: "0.35s" }}>
              SetHub gives your secondary school, university or polytechnic class a private space to find
              classmates, celebrate birthdays, plan reunions, run elections and keep dues transparent. One
              account works for every school you attended.
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-3 animate-rise" style={{ animationDelay: "0.45s" }}>
              <Link href="/signup" className="btn btn-primary btn-lg group">
                Find your set
                <IconArrow size={18} className="transition-transform group-hover:translate-x-1" />
              </Link>
              <Link href="/login" className="btn btn-ghost btn-lg">I have an invite link</Link>
            </div>
            <p className="t-small mt-8 max-w-md text-[var(--color-muted)] animate-fade text-pretty" style={{ animationDelay: "0.6s" }}>
              Free to start, and it works in any phone&rsquo;s browser. Your WhatsApp group stays for the banter; SetHub keeps the directory, the dues and the decisions.
            </p>
          </div>

          {/* Photo collage with live-looking product moments */}
          <div className="relative mx-auto w-full max-w-[34rem] animate-rise" style={{ animationDelay: "0.2s" }}>
            <Photo name="friendsMural" priority data-static className="aspect-[4/5] w-[82%] shadow-[var(--shadow-lift)]" sizes="(min-width: 1024px) 34vw, 80vw" />
            <div className="absolute -bottom-6 right-0 w-[46%] rotate-[3deg] rounded-[var(--radius-xl)] border-4 border-[var(--color-canvas)] shadow-[var(--shadow-lift)]">
              <Photo name="graduates" priority data-static className="aspect-[3/4]" sizes="(min-width: 1024px) 18vw, 45vw" rounded="rounded-[calc(var(--radius-xl)-4px)]" />
            </div>

            <FloatCard className="float-slow right-2 top-[6%] w-[13rem] sm:left-[58%] sm:right-auto sm:w-[15rem]">
              <div className="flex items-center gap-2.5">
                <span className="grid h-9 w-9 place-items-center rounded-full bg-[var(--color-caution-soft)] text-[var(--color-caution-ink)]"><IconCake size={17} /></span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold leading-snug">Tolu&apos;s birthday is today</p>
                  <p className="text-xs text-[var(--color-muted)]">23 classmates signed her card</p>
                </div>
              </div>
            </FloatCard>

            <FloatCard className="float-slower -left-3 top-[44%] hidden w-[13.5rem] sm:block" style={{ ["--tilt" as string]: "-2deg" }}>
              <p className="text-[0.68rem] font-semibold uppercase tracking-[0.1em] text-[var(--color-subtle)]">Reunion · Sat 12 Sept</p>
              <p className="mt-1 text-sm font-semibold">64 going · 12 maybe</p>
              <div className="mt-2 flex -space-x-2">
                {["#0898A0", "#D9791C", "#6E6B8F", "#0F9D74", "#F0C875"].map((c, i) => (
                  <span key={c} className="h-6 w-6 rounded-full border-2 border-white" style={{ background: c, zIndex: 5 - i }} />
                ))}
              </div>
            </FloatCard>

            <FloatCard className="float-slow bottom-[8%] left-[4%] w-[14rem]" style={{ animationDelay: "1.2s" }}>
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold">2026 dues</p>
                <span className="chip chip-positive">Paid</span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--color-surface-2)]">
                <div className="bar-grow h-full w-[78%] rounded-full bg-[var(--color-brand)]" />
              </div>
              <p className="mt-1.5 text-xs text-[var(--color-muted)]">78% of the class has paid</p>
            </FloatCard>
            <p className="absolute -bottom-14 left-0 right-0 text-center text-xs text-[var(--color-subtle)]">
              Example set. Names and figures are for illustration.
            </p>
          </div>
        </div>
      </section>

      {/* ── Find your school ─────────────────────────────────────────────
          Replaces the scrolling list of school names, which read as a list of
          customers. A real search is honest and leads straight to joining. */}
      <section className="border-y border-[var(--color-line)] bg-[var(--color-canvas-2)]">
        <div className="mx-auto max-w-[76rem] px-5 py-12 sm:px-8 sm:py-14">
          <SchoolSearch />
        </div>
      </section>

      {/* ── What kind of set ─────────────────────────────────────────────── */}
      <section className="mx-auto max-w-[76rem] px-5 pt-20 sm:px-8 sm:pt-24">
        <Reveal className="max-w-2xl">
          <h2 className="t-h2 text-balance">What kind of set are you?</h2>
          <p className="t-lead mt-3 text-pretty">SetHub follows how your school was organised.</p>
        </Reveal>
        <ul className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {SET_TYPES.map((t, i) => (
            <Reveal key={t.id} delay={i * 60} as="li">
              <Link href={`/who-is-sethub-for#${t.id}`} className="card card-hover group flex h-full items-start gap-3.5 p-4 sm:flex-col sm:p-5">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[var(--radius-md)] bg-[var(--color-brand-soft)] text-[var(--color-brand-strong)]">
                  <t.icon size={20} />
                </span>
                <span className="min-w-0">
                  <span className="flex items-center gap-1.5 font-display text-[1.02rem] font-semibold">
                    {t.title}
                    <IconArrow size={14} className="text-[var(--color-brand-strong)] transition-transform group-hover:translate-x-1" />
                  </span>
                  <span className="mt-1 block text-[0.9rem] leading-relaxed text-[var(--color-muted)]">{t.body}</span>
                </span>
              </Link>
            </Reveal>
          ))}
        </ul>
      </section>

      {/* ── Why classmates join ─────────────────────────────────────────── */}
      <section className="mx-auto max-w-[76rem] px-5 py-20 sm:px-8 sm:py-28">
        <Reveal className="max-w-2xl">
          <p className="t-eyebrow">Features</p>
          <h2 className="t-h1 mt-3 text-balance">What SetHub does for your class</h2>
          <p className="t-lead mt-4 text-pretty">
            Keep track of classmates, remember important dates, and keep money and decisions on record,
            alongside your existing group chat.
          </p>
        </Reveal>

        <div className="mt-16 space-y-24 sm:space-y-28">
          <FeatureRow
            eyebrow="Find classmates"
            title="A class directory members keep up to date"
            body="Each member manages their own profile, so the directory shows where classmates are and what they do now."
            points={[
              "Search by name, nickname, house, hostel, department or city",
              "See what classmates do now and where they're based",
              "Browse businesses run by people from your set",
              "You choose what others can see on your profile",
            ]}
            href="/features#connect"
            linkLabel="How the directory works"
            visual={<Photo name="picnic" className="aspect-[5/4] shadow-[var(--shadow-card)]" caption={<>Find classmates by house, hostel or city</>} />}
          />
          <FeatureRow
            flip
            eyebrow="Celebrate"
            title="Birthdays and celebrations"
            body="See whose birthday is coming up and send a card the whole class can sign."
            points={[
              "Birthdays this week on everyone's dashboard",
              "Group greeting cards anyone in the set can sign",
              "Anniversaries and set celebrations with countdowns",
              "Members choose whether their birthday is shown",
            ]}
            href="/features#celebrate"
            linkLabel="How birthdays and cards work"
            visual={<Photo name="birthdayCake" className="aspect-[5/4] shadow-[var(--shadow-card)]" caption={<>🎂 23 classmates signed Tolu&apos;s birthday card</>} />}
          />
          <FeatureRow
            eyebrow="Money in the open"
            title="Transparent dues and spending"
            body="Dues, payments and expenses are recorded in one ledger that every member can see."
            points={[
              "Dues for the whole set or just one department",
              "Members upload proof of payment; the treasurer confirms it",
              "Every expense recorded with who approved it",
              "Statements and exports for audits and AGMs",
            ]}
            href="/features#money"
            linkLabel="How dues tracking works"
            visual={
              <div className="relative pb-32 sm:pb-36">
                <Photo name="duesNaira" focus="50% 50%" className="aspect-[4/5] shadow-[var(--shadow-card)] sm:aspect-[1/1]" />
                <div className="absolute bottom-0 right-0 w-[80%] sm:-right-6 sm:w-[72%]">
                  <FinancePreview />
                </div>
              </div>
            }
          />
          <div className="pt-6" />
          <FeatureRow
            flip
            eyebrow="Plan events"
            title="Events and reunions"
            body="Create events, collect RSVPs and keep everything in one calendar. Share photos in an album afterwards."
            points={[
              "Events with RSVPs, venues and online links",
              "One calendar for reunions, AGMs and dues deadlines",
              "Polls to settle the date and venue",
              "Shared albums for the photos afterwards",
            ]}
            href="/features#organise"
            linkLabel="How events and RSVPs work"
            visual={<Photo name="dancing" className="aspect-[5/4] shadow-[var(--shadow-card)]" caption={<>Reunion 2026 · 64 going</>} />}
          />
        </div>
      </section>

      {/* ── Where the money goes ─────────────────────────────────────────── */}
      <section className="mx-auto max-w-[76rem] px-5 pb-20 sm:px-8 sm:pb-28">
        <Reveal className="max-w-2xl">
          <p className="t-eyebrow">Your money</p>
          <h2 className="t-h1 mt-3 text-balance">Where does your set&apos;s money go?</h2>
          <p className="t-lead mt-4 text-pretty">
            Straight into your set&apos;s own bank account. SetHub keeps the record, never the money.
          </p>
        </Reveal>
        <ol className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {MONEY_STEPS.map((m, i) => (
            <Reveal key={m.title} delay={i * 70} as="li">
              <div className="card h-full p-5 sm:p-6">
                <span className="grid h-9 w-9 place-items-center rounded-full bg-[var(--color-brand-soft)] font-display text-sm font-semibold text-[var(--color-brand-strong)]">{i + 1}</span>
                <h3 className="t-h3 mt-4">{m.title}</h3>
                <p className="mt-2 text-[0.92rem] leading-relaxed text-[var(--color-muted)]">{m.body}</p>
              </div>
            </Reveal>
          ))}
        </ol>
        <p className="mt-6 flex max-w-3xl items-start gap-2.5 text-[0.92rem] leading-relaxed text-[var(--color-ink-2)]">
          <IconWallet size={18} className="mt-0.5 shrink-0 text-[var(--color-brand-strong)]" />
          <span>SetHub never holds, moves or touches your set&apos;s money. A set can only collect dues after we&apos;ve checked that its organisers represent the class.</span>
        </p>
      </section>

      {/* ── Everything else ─────────────────────────────────────────────── */}
      <section className="border-y border-[var(--color-line)] bg-[var(--color-canvas-2)]">
        <div className="mx-auto max-w-[76rem] px-5 py-20 sm:px-8 sm:py-24">
          <Reveal className="flex flex-wrap items-end justify-between gap-6">
            <div className="max-w-xl">
              <p className="t-eyebrow">More features</p>
              <h2 className="t-h1 mt-3 text-balance">Tools for running your set</h2>
            </div>
            <Link href="/features" className="btn btn-ghost">See all features</Link>
          </Reveal>
          {/* Phones: two columns, icon and title only, so six tools fit on one screen. */}
          <div className="mt-10 grid grid-cols-2 gap-3 sm:mt-12 sm:gap-4 lg:grid-cols-3">
            {MORE.map((f, i) => (
              <Reveal key={f.title} delay={i * 60}>
                <article className="card card-hover group h-full p-4 sm:p-6">
                  <span className="grid h-11 w-11 place-items-center rounded-[var(--radius-md)] bg-[var(--color-brand-soft)] text-[var(--color-brand-dark)] transition-transform duration-500 group-hover:-rotate-6 group-hover:scale-105">
                    <f.icon size={22} />
                  </span>
                  <h3 className="t-h3 mt-3 text-[1rem] sm:mt-4 sm:text-[1.125rem]">{f.title}</h3>
                  <p className="mt-2 hidden text-[0.92rem] leading-relaxed text-[var(--color-muted)] sm:block">{f.body}</p>
                </article>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ── Departments ─────────────────────────────────────────────────── */}
      <section className="mx-auto grid max-w-[76rem] items-center gap-14 px-5 py-20 sm:px-8 sm:py-28 lg:grid-cols-2">
        <Reveal>
          <p className="t-eyebrow">Built for universities too</p>
          <h2 className="t-h1 mt-3 text-balance">Every department gets its own space</h2>
          <p className="t-lead mt-4 text-pretty">
            In a university set, each department can have private channels, announcements, events, dues and
            admins of its own, while the whole class still shares one set-wide space.
          </p>
          <ul className="mt-7 space-y-3.5">
            <Check>Department channels are visible only to that department</Check>
            <Check>Department admins can invite their own members</Check>
            <Check>Department dues are tracked separately</Check>
            <Check>Set-wide channels stay open to everyone</Check>
          </ul>
        </Reveal>
        <Reveal delay={120}><DepartmentPreview /></Reveal>
      </section>

      {/* ── Trust ───────────────────────────────────────────────────────── */}
      <section className="mx-auto max-w-[76rem] px-5 pb-20 sm:px-8 sm:pb-28">
        <Reveal>
          <div className="card-brand grain relative overflow-hidden p-8 sm:p-12">
            <div className="relative grid gap-10 lg:grid-cols-[1fr_1.1fr] lg:items-center">
              <div>
                <p className="t-eyebrow text-[var(--color-brand-mid)]!">Safe by design</p>
                <h2 className="t-h1 mt-4 text-white text-balance">Private sets with verified organisers</h2>
                <p className="mt-4 max-w-xl text-[1.02rem] leading-relaxed text-white/85">
                  Only members can see inside a set. Before a set can collect dues, the SetHub team checks
                  that its organisers represent the class.
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {[
                  { t: "Verified sets", d: "Dues and fundraising unlock only after SetHub verifies the organisers." },
                  { t: "Private by default", d: "Nothing in a set is visible to the public or to other sets." },
                  { t: "You control your profile", d: "Choose who sees your phone, birthday and location." },
                  { t: "Report a problem", d: "Anyone can flag a set that was started by the wrong person." },
                ].map((c) => (
                  <div key={c.t} className="rounded-[var(--radius-md)] border border-white/20 bg-white/10 p-4 backdrop-blur">
                    <p className="font-display text-[0.98rem] font-semibold text-white">{c.t}</p>
                    <p className="mt-1 text-sm leading-relaxed text-white/80">{c.d}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </Reveal>
      </section>

      {/* ── WhatsApp ────────────────────────────────────────────────────── */}
      <section className="mx-auto grid max-w-[76rem] items-center gap-12 px-5 pb-20 sm:px-8 sm:pb-28 lg:grid-cols-[0.9fr_1.1fr]">
        <Reveal>
          <Photo name="messagingPhone" className="aspect-[4/5] max-w-md shadow-[var(--shadow-card)]" sizes="(min-width: 1024px) 30vw, 90vw" />
        </Reveal>
        <Reveal delay={100}>
          <p className="t-eyebrow">Works with WhatsApp</p>
          <h2 className="t-h1 mt-4 text-balance">Use SetHub alongside your WhatsApp group</h2>
          <p className="t-lead mt-4 text-pretty">
            Your group chat stays where it is. SetHub keeps the records, and you can share to WhatsApp from SetHub.
          </p>
          <ul className="mt-7 space-y-3.5">
            <Check>Share your set&apos;s invite link to the group in one tap</Check>
            <Check>Send classmates a personal invite message one by one</Check>
            <Check>Share announcements to WhatsApp straight from SetHub</Check>
            <Check>Link your WhatsApp group from the set dashboard</Check>
          </ul>
        </Reveal>
      </section>

      {/* ── Install ─────────────────────────────────────────────────────── */}
      <section id="get-the-app" className="mx-auto max-w-[76rem] scroll-mt-24 px-5 pb-20 sm:px-8 sm:pb-28">
        <Reveal className="max-w-2xl">
          <p className="t-eyebrow">On your phone</p>
          <h2 className="t-h1 mt-3 text-balance">Get SetHub on your phone</h2>
          <p className="t-lead mt-4 text-pretty">
            No app store needed. Add SetHub to your home screen and it opens like an app, with notifications for
            messages, dues and elections.
          </p>
        </Reveal>
        <div className="mt-10 grid gap-4 md:grid-cols-2">
          {[
            {
              title: "iPhone and iPad",
              steps: [
                "Open SetHub in Safari.",
                "Tap the Share button (the square with an arrow).",
                "Scroll down and tap “Add to Home Screen”, then “Add”.",
                "Open SetHub from your home screen and allow notifications.",
              ],
              note: "Notifications need iOS 16.4 or later, and only work once SetHub is on your home screen.",
            },
            {
              title: "Android",
              steps: [
                "Open SetHub in Chrome.",
                "Tap “Install app” when it appears, or open the ⋮ menu and choose “Install app”.",
                "Open SetHub from your home screen and allow notifications.",
              ],
              note: "Notifications also work in Chrome without installing.",
            },
          ].map((d, i) => (
            <Reveal key={d.title} delay={i * 80}>
              <div className="card h-full p-5 sm:p-6">
                <h3 className="t-h3">{d.title}</h3>
                <ol className="mt-4 space-y-3">
                  {d.steps.map((step, n) => (
                    <li key={step} className="flex items-start gap-3 text-[0.95rem] leading-relaxed text-[var(--color-ink-2)]">
                      <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[var(--color-brand-soft)] text-xs font-semibold text-[var(--color-brand-strong)]">{n + 1}</span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
                <p className="mt-4 text-sm text-[var(--color-muted)]">{d.note}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* ── How ─────────────────────────────────────────────────────────── */}
      <section className="border-t border-[var(--color-line)] bg-[var(--color-canvas-2)]">
        <div className="mx-auto max-w-[76rem] px-5 py-20 sm:px-8 sm:py-24">
          <Reveal>
            <p className="t-eyebrow">Getting started</p>
            <h2 className="t-h1 mt-3 max-w-xl text-balance">How to get started</h2>
          </Reveal>
          <div className="relative mt-12">
          <div aria-hidden="true" className="absolute left-0 right-0 top-[2.15rem] hidden h-px bg-[var(--color-line-strong)] lg:block" />
          <ol className="relative grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {FLOW.map((s, i) => (
              <Reveal key={s.step} delay={i * 90} as="li">
                <div className="card relative h-full p-6">
                  <span className="grid h-9 w-9 place-items-center rounded-full bg-[var(--color-brand-strong)] font-display text-sm font-semibold text-white shadow-sm">{s.step}</span>
                  <h3 className="t-h3 mt-4">{s.title}</h3>
                  <p className="mt-2 text-[0.92rem] leading-relaxed text-[var(--color-muted)]">{s.body}</p>
                </div>
              </Reveal>
            ))}
          </ol>
          </div>

          {/* Set-up help: easy to promise while sets are few, and how the first sets are won. */}
          <Reveal>
            <div className="mt-6 flex flex-col gap-4 rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-surface)] p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
              <div className="max-w-xl">
                <h3 className="t-h3">We&apos;ll set up your set with you</h3>
                <p className="mt-1.5 text-[0.95rem] leading-relaxed text-[var(--color-muted)]">
                  Book a free 20-minute call. We&apos;ll create your set, add your EXCO and dues, and write your WhatsApp invite together.
                </p>
              </div>
              <SetupHelpButton />
            </div>
          </Reveal>
        </div>
      </section>

      {/* ── CTA ─────────────────────────────────────────────────────────── */}
      <section className="mx-auto max-w-[76rem] px-5 py-20 sm:px-8 sm:py-28">
        <Reveal>
          <div className="relative overflow-hidden rounded-[var(--radius-2xl)]">
            <Photo name="graduates" focus="50% 42%" className="absolute inset-0 h-full w-full" rounded="rounded-none" sizes="100vw" />
            <div className="absolute inset-0 bg-[var(--color-brand-deep)]/85" />
            <div className="relative max-w-xl p-8 sm:p-14">
              <LogoMark size={44} tone="cream" />
              <h2 className="t-h1 mt-6 text-white text-balance">Start your set on SetHub</h2>
              <p className="mt-4 text-[1.05rem] leading-relaxed text-white/85">
                Create your set, invite your classmates and keep your records in one place.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link href="/signup" className="btn btn-lg group bg-white text-[var(--color-brand-deep)] hover:bg-white/90">
                  Create your free account
                  <IconArrow size={18} className="transition-transform group-hover:translate-x-1" />
                </Link>
                <Link href="/talk-to-sales" className="btn btn-lg border border-white/40 text-white hover:bg-white/10">Talk to us</Link>
              </div>
            </div>
          </div>
        </Reveal>
      </section>
    </div>
  );
}

/* ── Decorative product previews (static, no data) ───────────────────────── */

function DepartmentPreview() {
  const departments = [
    { n: "Computer Science", m: 34, c: "#0898A0" },
    { n: "Mechanical Engineering", m: 28, c: "#6E6B8F" },
    { n: "Accounting", m: 41, c: "#0F9D74" },
    { n: "Mass Communication", m: 22, c: "#D9791C" },
  ];
  return (
    <div className="card p-5 shadow-[var(--shadow-lift)]">
      <div className="flex items-center justify-between">
        <p className="font-display text-sm font-semibold">Departments · Class of 2012</p>
        <span className="chip chip-brand">12 total</span>
      </div>
      <ul className="mt-4 space-y-2">
        {departments.map((d) => (
          <li key={d.n} className="flex items-center gap-3 rounded-[var(--radius-md)] border border-[var(--color-line)] p-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[var(--radius-sm)] font-display text-xs font-semibold text-white" style={{ background: d.c }}>
              {d.n.split(" ").map((w) => w[0]).join("").slice(0, 2)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{d.n}</p>
              <p className="text-xs text-[var(--color-subtle)]">
                {d.m} members · #{d.n.toLowerCase().split(" ")[0]}-general
              </p>
            </div>
            <span className="chip">Private</span>
          </li>
        ))}
      </ul>
      <div className="mt-4 rounded-[var(--radius-md)] bg-[var(--color-brand-soft)] p-3.5">
        <p className="text-xs leading-relaxed text-[var(--color-brand-deep)]">
          <strong>Set-wide space stays shared.</strong> #general, the reunion committee and the
          school project are visible to every department in the class.
        </p>
      </div>
    </div>
  );
}

function FinancePreview() {
  const months = [
    { m: "Apr", i: 62, e: 30 }, { m: "May", i: 74, e: 41 }, { m: "Jun", i: 55, e: 48 },
    { m: "Jul", i: 92, e: 36 }, { m: "Aug", i: 81, e: 52 }, { m: "Sep", i: 100, e: 44 },
  ];
  const chartWidth = 360;
  const chartHeight = 150;
  const chartPadding = 12;
  const points = months.map((month, index) => {
    const x = chartPadding + (index * (chartWidth - chartPadding * 2)) / (months.length - 1);
    const y = chartPadding + ((100 - month.i) * (chartHeight - chartPadding * 2)) / 100;
    return `${x},${y}`;
  }).join(" ");
  return (
    <div className="card p-4 shadow-[var(--shadow-lift)] sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="t-eyebrow">Example set · balance</p>
          <p className="tabular mt-1.5 whitespace-nowrap font-display text-[1.6rem] font-semibold leading-none sm:text-[2.1rem]">₦2,418,500</p>
        </div>
        <span className="chip chip-positive">+18% this quarter</span>
      </div>

      <div className="relative mt-7 flex items-end gap-3" style={{ height: 150 }}>
        <svg
          className="pointer-events-none absolute inset-0 h-[150px] w-full overflow-visible"
          viewBox={`0 0 ${chartWidth} ${chartHeight}`}
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="balance-trend-fill" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="var(--color-brand)" stopOpacity="0.22" />
              <stop offset="100%" stopColor="var(--color-brand)" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[25, 50, 75].map((y) => (
            <line
              key={y}
              x1="0"
              x2={chartWidth}
              y1={(chartHeight * y) / 100}
              y2={(chartHeight * y) / 100}
              stroke="var(--color-line)"
              strokeDasharray="3 5"
            />
          ))}
          <polygon
            points={`${chartPadding},${chartHeight - chartPadding} ${points} ${chartWidth - chartPadding},${chartHeight - chartPadding}`}
            fill="url(#balance-trend-fill)"
          />
          <polyline
            points={points}
            fill="none"
            stroke="var(--color-brand-deep)"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {points.split(" ").map((point) => {
            const [cx, cy] = point.split(",");
            return <circle key={point} cx={cx} cy={cy} r="3.75" fill="var(--color-surface)" stroke="var(--color-brand-deep)" strokeWidth="2.5" />;
          })}
        </svg>
        {months.map((m) => (
          <div key={m.m} className="relative z-10 flex flex-1 flex-col items-center gap-1.5">
            <div className="flex h-full w-full items-end justify-center gap-1 opacity-80">
              <div className="w-1/2 max-w-[22px] rounded-t-md bg-[var(--color-brand)]" style={{ height: `${m.i}%` }} />
              <div className="w-1/2 max-w-[22px] rounded-t-md bg-[var(--color-plum)] opacity-70" style={{ height: `${m.e}%` }} />
            </div>
            <span className="text-[0.68rem] font-semibold text-[var(--color-subtle)]">{m.m}</span>
          </div>
        ))}
      </div>

      <div className="mt-6 grid grid-cols-3 gap-3 border-t border-[var(--color-line)] pt-5">
        {[
          { l: "Collected", v: "₦3.9m" },
          { l: "Owed", v: "₦640k" },
          { l: "Paid rate", v: "86%" },
        ].map((s) => (
          <div key={s.l} className="min-w-0">
            <p className="whitespace-nowrap text-[0.75rem] font-semibold text-[var(--color-subtle)]">{s.l}</p>
            <p className="tabular mt-1 whitespace-nowrap font-display text-base font-semibold sm:text-lg">{s.v}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * WhatsApp when a set-up number is configured (NEXT_PUBLIC_SETUP_WHATSAPP, digits
 * with country code), otherwise the Talk to us page.
 */
function SetupHelpButton() {
  const number = (process.env.NEXT_PUBLIC_SETUP_WHATSAPP ?? "").replace(/\D/g, "");
  if (number) {
    const text = encodeURIComponent("Hi SetHub, I'd like help setting up our set.");
    return (
      <a href={`https://wa.me/${number}?text=${text}`} target="_blank" rel="noopener noreferrer" className="btn btn-primary shrink-0">
        <IconWhatsapp size={18} /> Book a set-up call
      </a>
    );
  }
  return (
    <Link href="/talk-to-sales" className="btn btn-primary shrink-0">Book a set-up call</Link>
  );
}
