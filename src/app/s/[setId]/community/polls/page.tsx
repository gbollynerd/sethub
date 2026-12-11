import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { can, getWorkspace } from "@/lib/workspace";
import { Badge, EmptyState, PageHeader } from "@/components/ui";
import { PollComposer } from "@/components/community/poll-composer";
import { Pagination } from "@/components/pagination";
import { IconChevron, IconPoll } from "@/components/icons";
import { countdown, formatDate, num } from "@/lib/format";
import { readPaging, withParams } from "@/lib/paging";

export const metadata = { title: "Polls" };
export const dynamic = "force-dynamic";

type Tab = "open" | "closed" | "all";

export default async function PollsPage({
  params,
  searchParams,
}: {
  params: Promise<{ setId: string }>;
  searchParams: Promise<{ tab?: string; page?: string }>;
}) {
  const { setId } = await params;
  const sp = await searchParams;
  const ws = await getWorkspace(setId);
  const supabase = await createClient();
  const pg = readPaging(sp, { allowed: [20], defaultPer: 20 });
  const tab: Tab = sp.tab === "closed" || sp.tab === "open" ? sp.tab : "all";
  const nowIso = new Date().toISOString();

  let query = supabase
    .from("polls")
    .select("id, question, kind, is_anonymous, audience, status, opens_at, closes_at, vote_count, created_at, set_departments ( name )", { count: "exact" })
    .eq("set_id", setId);
  if (tab === "open") query = query.eq("status", "open").or(`closes_at.is.null,closes_at.gt.${nowIso}`);
  if (tab === "closed") query = query.or(`status.neq.open,closes_at.lte.${nowIso}`);
  query = query.order("created_at", { ascending: false }).range(pg.from, pg.to);

  const [{ data: polls, count }, { data: myVotes }, { count: openCount }] = await Promise.all([
    query,
    supabase.from("poll_votes").select("poll_id").eq("membership_id", ws.membershipId),
    supabase.from("polls").select("id", { count: "exact", head: true }).eq("set_id", setId).eq("status", "open")
      .or(`closes_at.is.null,closes_at.gt.${nowIso}`),
  ]);
  const voted = new Set((myVotes ?? []).map((v) => v.poll_id as string));

  const path = `/s/${setId}/community/polls`;
  const tabs: Array<[Tab, string]> = [["all", "All polls"], ["open", `Open (${openCount ?? 0})`], ["closed", "Closed"]];

  return (
    <div className="mx-auto max-w-[76rem]">
      <PageHeader eyebrow={ws.set.name} title="Polls" description="Ask the set a question and see the results." />

      {can(ws, "polls.create") ? (
        <div className="mb-6">
          <PollComposer setId={setId} />
        </div>
      ) : null}

      <nav aria-label="Poll filter" className="mb-4 flex flex-wrap gap-2">
        {tabs.map(([t, label]) => (
          <Link
            key={t}
            href={withParams(path, {}, { tab: t === "all" ? null : t })}
            aria-current={tab === t ? "page" : undefined}
            className={`chip transition ${tab === t ? "chip-brand" : "hover:border-[var(--color-ink)]"}`}
          >
            {label}
          </Link>
        ))}
      </nav>

      {!polls?.length ? (
        <EmptyState
          icon="poll"
          title={tab === "open" ? "No open polls" : tab === "closed" ? "No closed polls" : "No polls yet"}
          description={tab === "open" ? "When an executive opens a poll it appears here." : "Polls appear here once they are created."}
        />
      ) : (
        <ul className="card divide-y divide-[var(--color-line)] overflow-hidden p-0">
          {polls.map((p) => {
            const isOpen = p.status === "open" && (!p.closes_at || (p.closes_at as string) > nowIso) && (p.opens_at as string) <= nowIso;
            const notYet = p.status === "open" && (p.opens_at as string) > nowIso;
            const dept = (Array.isArray(p.set_departments) ? p.set_departments[0] : p.set_departments) as { name: string } | null;
            const mine = voted.has(p.id as string);
            return (
              <li key={p.id}>
                <Link href={`${path}/${p.id}`} className="group flex items-center gap-4 px-5 py-4 transition-colors hover:bg-[var(--color-canvas-2)]">
                  <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${isOpen ? "bg-[var(--color-brand-soft)] text-[var(--color-brand-dark)]" : "bg-[var(--color-canvas-2)] text-[var(--color-subtle)]"}`}>
                    <IconPoll size={19} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold leading-snug group-hover:underline">{p.question}</span>
                    <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--color-subtle)]">
                      <span>{num(p.vote_count as number)} {p.vote_count === 1 ? "vote" : "votes"}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {isOpen
                          ? p.closes_at ? `Closes ${countdown(p.closes_at as string)}` : "No closing date"
                          : notYet ? `Opens ${formatDate(p.opens_at as string)}`
                          : `Closed ${p.closes_at ? formatDate(p.closes_at as string) : ""}`}
                      </span>
                      {dept ? <><span aria-hidden="true">·</span><span>{dept.name}</span></> : null}
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
                    {mine ? <Badge tone="positive" icon="check">You voted</Badge> : isOpen ? <Badge tone="brand">Vote now</Badge> : null}
                    {p.audience === "exco" ? <Badge tone="plum">EXCO only</Badge> : null}
                    {isOpen ? null : notYet ? <Badge tone="caution">Scheduled</Badge> : <Badge>Closed</Badge>}
                  </span>
                  <IconChevron size={16} className="shrink-0 text-[var(--color-subtle)] transition-transform group-hover:translate-x-0.5" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      <Pagination path={path} searchParams={sp as Record<string, string | undefined>} page={pg.page} per={pg.per} total={count ?? 0} noun="polls" />
    </div>
  );
}
