import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getWorkspace } from "@/lib/workspace";
import { getAttention } from "@/lib/attention";
import { Badge, PageHeader } from "@/components/ui";
import { IconArrow, IconCommunity, IconMegaphone, IconPoll, IconQuiz } from "@/components/icons";

export const metadata = { title: "Community" };
export const dynamic = "force-dynamic";

export default async function CommunityPage({ params }: { params: Promise<{ setId: string }> }) {
  const { setId } = await params;
  const ws = await getWorkspace(setId);
  const supabase = await createClient();

  const [ann, groups, polls, quizzes, attention] = await Promise.all([
    supabase.from("announcements").select("id", { count: "exact", head: true }).eq("set_id", setId),
    supabase.from("groups").select("id", { count: "exact", head: true }).eq("set_id", setId).is("archived_at", null),
    supabase.from("polls").select("id", { count: "exact", head: true }).eq("set_id", setId).eq("status", "open"),
    supabase.from("quizzes").select("id", { count: "exact", head: true }).eq("set_id", setId),
    getAttention(setId),
  ]);

  // "waiting" is what feeds the Community menu badge: polls you haven't
  // voted on and quizzes you haven't played. Shown as a dot on that card.
  const tiles: Array<{
    href: string; icon: typeof IconMegaphone; title: string; body: string;
    count: number; unit: string; tone: string; waiting?: number; waitingLabel?: string;
  }> = [
    {
      href: `/s/${setId}/community/announcements`, icon: IconMegaphone, title: "Announcements",
      body: "Official notices from your executives.",
      count: ann.count ?? 0, unit: "posted", tone: "bg-[var(--color-brand-soft)] text-[var(--color-brand-dark)]",
    },
    {
      href: `/s/${setId}/community/groups`, icon: IconCommunity, title: "Groups & committees",
      body: "Committees and groups, each with an optional private channel.",
      count: groups.count ?? 0, unit: "active", tone: "bg-[var(--color-plum-soft)] text-[var(--color-plum)]",
    },
    {
      href: `/s/${setId}/community/polls`, icon: IconPoll, title: "Polls",
      body: "Quick decisions without a full election. Anonymous or open, single or multiple choice.",
      count: polls.count ?? 0, unit: "open now", waiting: attention.polls, waitingLabel: "to vote on", tone: "bg-[var(--color-caution-soft)] text-[var(--color-caution-ink)]",
    },
    {
      href: `/s/${setId}/community/quizzes`, icon: IconQuiz, title: "Quizzes & trivia",
      body: "Trivia about your school years, with a leaderboard.",
      count: quizzes.count ?? 0, unit: "created", waiting: attention.quizzes, waitingLabel: "to play", tone: "bg-[var(--color-positive-soft)] text-[var(--color-positive-ink)]",
    },
  ];

  return (
    <div className="mx-auto max-w-[76rem]">
      <PageHeader
        eyebrow={ws.set.name}
        title="Community"
        description="Announcements, groups, polls and quizzes for your set."
      />

      <div className="stagger grid gap-4 sm:grid-cols-2">
        {tiles.map((t) => (
          <Link key={t.href} href={t.href} className="card card-hover group relative flex flex-col p-6">
            {t.waiting && t.waiting > 0 ? (
              <span
                className="tabular absolute right-5 top-5 grid h-6 min-w-6 place-items-center rounded-full bg-[var(--color-critical-ink)] px-1.5 text-[0.72rem] font-semibold leading-none text-white"
                aria-label={`${t.waiting} ${t.waitingLabel}`}
              >
                {t.waiting > 99 ? "99+" : t.waiting}
              </span>
            ) : null}
            <span className={`grid h-12 w-12 place-items-center rounded-[var(--radius-md)] ${t.tone}`}>
              <t.icon size={22} />
            </span>
            <div className="mt-4 flex items-center gap-3">
              <h2 className="t-h3">{t.title}</h2>
              <Badge>{t.count} {t.unit}</Badge>
            </div>
            <p className="mt-2 flex-1 text-sm leading-relaxed text-[var(--color-muted)]">{t.body}</p>
            <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--color-brand-dark)]">
              Open <IconArrow size={15} className="transition-transform group-hover:translate-x-0.5" />
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}
