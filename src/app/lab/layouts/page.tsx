import { notFound } from "next/navigation";
import { ExpandableText } from "@/components/expandable-text";
import { Field, TextArea } from "@/components/forms";
import { LIMITS } from "@/lib/text-limits";
import { StatTile } from "@/components/ui";
import { WelcomeBanner } from "@/components/dashboard/welcome-banner";
import { PollRow } from "@/components/community/poll-row";
import { QuizLiveCard, QuizPastRow, QuizStandings, type StandingRow } from "@/components/community/quiz-rows";
import { QuizLeadersCard } from "@/components/dashboard/quiz-leaders-card";
import { ProfileProgress } from "@/components/dashboard/profile-progress";
import { JoinDetailsSample } from "@/app/lab/layouts/join-details-sample";
import { AnnouncementList } from "@/components/lists";
import { CardWall, type WallCard } from "@/components/celebrations/card-wall";
import { CardStudio } from "@/components/celebrations/card-studio";
import { FRONTS_FOR, OCCASIONS } from "@/lib/card-designs";
import { JoinSetButton } from "@/components/onboarding/join-set-button";
import { BusinessCard, type BusinessCardData } from "@/components/business/business-card";
import { BusinessFields } from "@/components/business/business-fields";
import { ProfilePageSettings } from "@/components/profile/profile-page-settings";

/**
 * Layout lab: the real list and banner components filled with awkward sample
 * data (long titles, long messages, many cards). Used by
 * scripts/responsive-check.mjs to test phone, tablet and desktop widths
 * without touching real sets. Off unless LAYOUT_LAB=1, so it 404s in production.
 */
export const dynamic = "force-dynamic";
export const metadata = { title: "Layout lab", robots: { index: false } };

const day = 86_400_000;
const iso = (offsetDays: number) => new Date(Date.now() + offsetDays * day).toISOString();

const LONG_QUESTION =
  "Please signify if you would be attending the Mayflower 71st anniversary celebration and the alumni dinner that follows on Saturday evening.";
const LONG_MESSAGE =
  "Happy birthday! Wishing you good health, joy and many more years. Remember the night we sneaked out to buy suya behind the chapel and the house master caught us on the way back? Still laughing about it twenty years later. Proud to call you my classmate and friend. Have a wonderful day with your family and enjoy every moment.";
const NAMES = ["Damilare Idowu", "Damilola Asinwo", "Opeoluwa Bankole", "Oluwaponmile Adegboyega", "Femi Faluta", "Seyi Ayodele", "Idowu Dosumu"];

const cards: WallCard[] = Array.from({ length: 14 }, (_, i) => ({
  id: `card-${i}`,
  occasion: OCCASIONS[i % OCCASIONS.length].key,
  // A design from before the redesign, then each front and pen on offer.
  design: i === 3 ? "confetti" : `${FRONTS_FOR[OCCASIONS[i % OCCASIONS.length].key][i < 7 ? 0 : 1] ?? "hibiscus"}${i % 4 === 2 ? ".red" : ""}`,
  message: i % 3 === 0 ? LONG_MESSAGE : i % 3 === 1 ? "Ẹ kú ọjọ́ ìbí! Many more years." : "Cheers to another year. Proud to be your classmate.",
  from: NAMES[i % NAMES.length],
  fromHref: null,
  when: `${i + 1} days ago`,
  canRemove: i === 0,
  mine: i === 0,
  fresh: i === 1,
  pinned: i === 2,
  reactions: i === 2 ? [{ emoji: "❤️", count: 3, mine: false }] : [],
}));

const standings: StandingRow[] = NAMES.map((name, i) => ({
  membership_id: `m${i}`, name: i === 1 ? "Oluwaponmileoluwa Adegboyega-Onafowokan" : name, avatar_url: null,
  points: [24, 21, 21, 17, 12, 12, 1][i], max_points: 25, quizzes_played: 2, avg_secs: 60 + i, rank: i + 1,
}));

const manyStandings: StandingRow[] = Array.from({ length: 18 }, (_, i) => ({
  ...standings[i % standings.length], membership_id: `m${i}`, points: 40 - i * 2, rank: i + 1,
}));

const businesses: BusinessCardData[] = [
  {
    id: "b1", name: "Example Interiors, Architecture and Visual Arts Studio Limited", category: "Vehicles, transport & logistics",
    description: LONG_MESSAGE, logo_url: null, city: "Ijebu Ode", state: "Ogun", country: "Nigeria",
    offerings: ["Structural engineering plans", "Commercial space planning", "Residential refurbishments", "Quantity surveying reports", "Contractors & procurement"],
    whatsapp: "+2348000000000", instagram: "@example.studio", linkedin: "https://www.linkedin.com/company/example", website: "https://example.com", email: "hello@example.com",
  },
  { id: "b2", name: "Example Foods", category: "Food & hospitality", description: null, logo_url: null, city: null, state: "Lagos", country: "Nigeria", offerings: [], instagram: "examplefoods" },
  { id: "b3", name: "Example Logistics", category: null, description: "Same-day delivery.", logo_url: null, city: "Houston", state: "Texas", country: "United States", offerings: ["Delivery"] },
];

export default function LayoutLab() {
  if (process.env.LAYOUT_LAB !== "1") notFound();

  return (
    <main className="app-main min-w-0 px-4 pt-5 sm:px-7 sm:pt-8">
      <div className="mx-auto max-w-[76rem] space-y-10 pb-16">
        <section data-testid="welcome">
          <WelcomeBanner setId="lab" place="Mayflower School, Ikenne — Class of 2008" />
        </section>

        <section data-testid="stats">
          <div className="stat-grid grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            <StatTile label="Members" value="9" sub="7 joined this month" icon="people" tone="brand" />
            <StatTile label="Your dues" value="₦0" sub="You are fully paid up" icon="wallet" tone="positive" />
            <StatTile label="Unread messages" value="0" sub="Across your channels" icon="chat" tone="info" />
            <StatTile label="Active projects" value="0" sub="School-wide" icon="school" tone="caution" />
          </div>
        </section>

        <section data-testid="polls">
          <ul className="card divide-y divide-[var(--color-line)] overflow-hidden p-0">
            <PollRow href="#" question={LONG_QUESTION} voteCount={3} isOpen notYet={false} opensAt={iso(-2)} closesAt={iso(20)} department={null} voted excoOnly={false} />
            <PollRow href="#" question="Venue for the AGM?" voteCount={1} isOpen notYet={false} opensAt={iso(-1)} closesAt={null} department="Computer Science" voted={false} excoOnly />
            <PollRow href="#" question={LONG_QUESTION} voteCount={0} isOpen={false} notYet opensAt={iso(5)} closesAt={iso(30)} department={null} voted={false} excoOnly={false} />
            <PollRow href="#" question="Should dues increase next year?" voteCount={42} isOpen={false} notYet={false} opensAt={iso(-40)} closesAt={iso(-3)} department="Mechanical and Biomedical Engineering" voted excoOnly />
          </ul>
        </section>

        <section data-testid="long-text" className="card space-y-4 p-5">
          <ExpandableText text={`A name on its own line\r\n\r\n${LONG_MESSAGE} ${LONG_MESSAGE}\r\n\r\n${LONG_MESSAGE} ${LONG_MESSAGE} ${LONG_MESSAGE}`} className="max-w-2xl" />
          <ExpandableText text="A short bio stays as it is." className="max-w-2xl" />
          <TextArea label="Bio" name="lab_bio" rows={4} maxLength={LIMITS.bio} defaultValue={"x".repeat(882)} />
          <TextArea label="One thing about you" name="lab_fact" rows={2} maxLength={LIMITS.funFact} />
          <Field label="Title" name="lab_title" />
        </section>

        <section data-testid="quiz-leaders" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <QuizLeadersCard setId="lab" meId="m4" board={{ rows: standings, period: "this", toPlay: { id: "q", title: "House trivia" } }} />
          <QuizLeadersCard setId="lab" meId="m2" board={{ rows: standings, period: "this", toPlay: null }} />
          <QuizLeadersCard setId="lab" meId="none" board={{ rows: standings, period: "this", toPlay: { id: "q", title: "House trivia" } }} />
          <QuizLeadersCard setId="lab" meId="m0" board={{ rows: standings, period: "last", toPlay: null }} />
          <QuizLeadersCard setId="lab" meId="none" board={{ rows: [], period: "last", toPlay: { id: "q", title: "House trivia" } }} />
          <QuizLeadersCard setId="lab" meId="none" board={{ rows: [], period: "last", toPlay: null }} />
        </section>

        <section data-testid="quiz-standings" className="card p-5 sm:p-6">
          <QuizStandings rows={manyStandings} setId="lab" meId="m16" />
        </section>
        <section data-testid="quiz-standings-few" className="card p-5 sm:p-6">
          <QuizStandings rows={standings.slice(0, 2)} setId="lab" meId="m1" mode="quiz" />
        </section>

        <section data-testid="profile-progress">
          <ProfileProgress
            steps={[
              { key: "photo", label: "Your photo", done: false, href: "#", needed: true },
              { key: "class", label: "Your class", done: false, href: "#", needed: true },
              { key: "house", label: "Your house", done: false, href: "#", needed: true },
              { key: "hostel", label: "Your hostel", done: false, href: "#", needed: true },
              { key: "city", label: "Where you live", done: true, href: "#" },
            ]}
          />
        </section>

        <section data-testid="join-details" className="card grid gap-4 p-5 sm:grid-cols-2">
          <JoinDetailsSample />
        </section>

        <section data-testid="quizzes" className="space-y-3">
          <ul className="space-y-3">
            <QuizLiveCard
              href="#"
              quiz={{
                id: "q1",
                title: "Mayflower history trivia: how well do you remember Tai Solarin's school and the old boys and girls who shaped it?",
                description: "Twenty questions about the school, the houses, the hostels and the teachers we all remember. Top score wins.",
                kind: "trivia",
                status: "open",
                time_limit_s: 600,
                prize: "₦10,000 airtime for the winner",
                closes_at: iso(3),
              }}
            />
          </ul>
          <ul className="space-y-2">
            <QuizPastRow href="#q2" quiz={{ id: "q2", title: "Class of 2008 end of year quiz night with questions about every house, hostel and prefect", kind: "quiz", status: "closed", opens_at: iso(-30) }} />
            <QuizPastRow href="#q3" editHref="#edit" quiz={{ id: "q3", title: "Draft quiz", kind: "quiz", status: "draft", opens_at: null }} />
          </ul>
        </section>

        <section data-testid="announcements">
          <AnnouncementList
            items={[
              {
                id: "a1",
                title: "Annual General Meeting notice for all members of the Class of 2008 and their families",
                summary: null,
                body: "Dear members,\n\nOur Annual General Meeting holds on Saturday 20 December at 4pm, Mayflower School main hall.\n\nAgenda:\n1. Welcome address\n2. Financial report\n3. Projects update\n4. Any other business\n\nYour attendance matters. Kindly confirm on the event page.",
                priority: "urgent",
                publish_at: iso(-1),
                is_pinned: true,
                department: { name: "Mechanical and Biomedical Engineering", color: "#0898A0" },
                author: "Oluwaponmile Adegboyega",
              },
              { id: "a2", title: "Dues reminder", summary: "This year's dues are open.", priority: "normal", publish_at: iso(-3), is_pinned: false, author: "Damilare Idowu" },
            ]}
          />
        </section>

        <CardWall
          title="Cards & wishes"
          hint={`${cards.length} cards from classmates`}
          cards={cards}
          to="Oluwaponmileoluwa"
          year={2008}
          setLabel="Mayflower Class of 2008"
          reactable={{ setId: "lab", membershipId: "lab" }}
          empty="No cards yet."
          storageKey="sh-cardwall-lab"
        />

        <section data-testid="join" className="card p-6 text-center">
          <JoinSetButton
            setId="lab"
            open
            next="#"
            options={{
              department_required: true,
              departments: [
                { id: "d1", name: "Computer Science" },
                { id: "d2", name: "Electrical and Electronics Engineering with Biomedical Option" },
              ],
              houses: [{ id: "h1", name: "Kaduna House" }, { id: "h2", name: "Ibadan House" }],
              hostels: [{ id: "x1", name: "Samuel Akande Hall of Residence (Male Senior Hostel)" }],
            }}
          />
        </section>

        <section data-testid="businesses" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {businesses.map((b) => <BusinessCard key={b.id} business={b} owner={{ name: "Oluwaponmileoluwa Adegboyega-Onafowokan", avatar: null, href: "#" }} />)}
        </section>

        <section data-testid="business-form" className="card space-y-4 p-5">
          <BusinessFields business={{ ...businesses[0], phone: null, category: "Bespoke tailoring (older)" }} country="NG" />
        </section>

        <section className="card p-5" data-testid="profile-settings">
          <ProfilePageSettings
            membershipId="lab"
            userId="lab"
            profileHref="#"
            initial={{ coverStyle: "adire", coverUrl: null, cardWall: "everyone", pinnedCardId: null, layout: { hidden: ["business"] }, featured: null }}
            cards={cards.slice(0, 5).map((c) => ({ id: c.id, label: `Birthday from ${c.from} · 11 Dec 2026` }))}
            businesses={[{ id: "b1", label: "Gbolly Designs and Visual Arts Studio, Lagos and Ibadan" }]}
            projects={[{ id: "p1", label: "Renovation of the Mayflower School library and science laboratories" }]}

          />
        </section>

        <section data-testid="studio">
          <CardStudio
            setId="lab"
            recipientMembershipId="lab"
            myMembershipId="lab"
            recipientName="Oluwaponmile Adegboyega"
            myName="Omogbolade Ajayi"
            setLabel="Mayflower Class of 2008"
            year={2008}
          />
        </section>
      </div>
    </main>
  );
}
