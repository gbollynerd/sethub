import Link from "next/link";
import type { ReactNode } from "react";
import { PlatformShell } from "@/components/platform/platform-shell";
import { holds, type PlatformAccess, type PlatformPerm } from "@/lib/platform-perms";
import { Badge } from "@/components/ui";
import { formatDate, plural } from "@/lib/format";
import { LiveSearch, LiveSelect } from "@/components/filters";
import { IconChevron } from "@/components/icons";
import { DeletionRequestControls, EditSetForm, ReportControls, SetAdminTools, VerifyControls } from "@/components/platform/platform-actions";
import { SchoolSuggestionReview, type SimilarSchool } from "@/components/platform/school-suggestion-review";
import { similarSchools } from "@/lib/school-match";

type Row = Record<string, unknown>;
export type PlatformData = {
  sets: Row[]; requests: Row[]; reports: Row[]; vouchRows: Row[]; suggestions: Row[];
  institutions: Row[]; deletions: Row[]; requesterRows: Row[];
};
type Tab = "schools" | "verify" | "reports" | "deletions" | "sets";
export type PlatformParams = { show?: string; q?: string; f?: string; sort?: string; page?: string };

const PAGE_SIZE = 20;
const one = <T,>(v: T | T[] | null | undefined) => (Array.isArray(v) ? v[0] : v) ?? null;
const str = (v: unknown) => (v == null ? "" : String(v));

const KIND_LABEL: Record<string, string> = {
  claim_ownership: "Ownership claim",
  impersonation: "Impersonation",
  wrong_school: "Wrong school or year",
  duplicate: "Duplicate set",
  other: "Other",
};
const URGENT_KINDS = new Set(["claim_ownership", "impersonation"]);

/** Whole days since a timestamp. */
const daysSince = (iso: unknown) => Math.max(0, Math.floor((Date.now() - new Date(str(iso)).getTime()) / 86_400_000));
const ageText = (d: number) => (d === 0 ? "today" : d === 1 ? "1 day" : `${d} days`);
const ageTone = (d: number) => (d >= 7 ? "critical" : d >= 3 ? "caution" : "default") as "critical" | "caution" | "default";

/** Lower-cased text a search matches against. */
const hay = (...parts: unknown[]) => parts.map(str).join(" ").toLowerCase();

function paginate<T>(items: T[], page: number) {
  const pages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const p = Math.min(Math.max(1, page), pages);
  return { slice: items.slice((p - 1) * PAGE_SIZE, p * PAGE_SIZE), page: p, pages, total: items.length };
}

/** The SetHub admin console, given everything it lists. */
export function PlatformView({ sp, data, access }: { sp: PlatformParams; data: PlatformData; access: PlatformAccess }) {
  const may = (p: PlatformPerm) => holds(access, p);
  const { sets, requests, reports, vouchRows, suggestions, institutions, deletions } = data;
  // ---------------------------------------------------------------- data ---
  const reqBySet = new Map((requests ?? []).map((r) => [r.set_id as string, r as Row]));
  const vouches = new Map<string, number>();
  for (const v of vouchRows ?? []) vouches.set(v.set_id as string, (vouches.get(v.set_id as string) ?? 0) + 1);

  const allSets = (sets ?? []) as Row[];
  const unverified = allSets.filter((s) => s.status !== "verified");
  const verifyRequests = unverified.filter((s) => reqBySet.has(s.id as string));
  const openReports = (reports ?? []) as Row[];
  const pendingSchools = ((suggestions ?? []) as Row[]).filter((r) => r.status === "pending" || r.status === "unverified");
  const reviewedSchools = ((suggestions ?? []) as Row[]).filter((r) => r.status === "verified" || r.status === "rejected");
  const pendingDeletions = ((deletions ?? []) as Row[]).filter((d) => d.status === "pending");
  const pastDeletions = ((deletions ?? []) as Row[]).filter((d) => d.status !== "pending");
  const deletionBySet = new Set(pendingDeletions.map((d) => d.set_id as string));
  const schoolList = (institutions ?? []) as SimilarSchool[];

  const requesters = new Map((data.requesterRows ?? []).map((r) => [r.id as string, r as Row]));

  const oldest = (dates: unknown[]) => (dates.length ? Math.max(...dates.map(daysSince)) : null);
  const NEEDS: Record<Tab, PlatformPerm | null> = { schools: "schools.manage", verify: "sets.verify", reports: "sets.verify", deletions: "sets.delete", sets: null };
  const queues = ([
    {
      key: "schools", label: "School suggestions", count: pendingSchools.length,
      oldest: oldest(pendingSchools.map((r) => r.created_at)), note: "Add to the directory or reject",
    },
    {
      key: "verify", label: "Verification requests", count: verifyRequests.length,
      oldest: oldest(verifyRequests.map((s) => reqBySet.get(s.id as string)?.created_at)),
      note: `${unverified.length} unverified set${unverified.length === 1 ? "" : "s"} in total`,
    },
    {
      key: "reports", label: "Reports & claims", count: openReports.length,
      oldest: oldest(openReports.map((r) => r.created_at)),
      urgent: openReports.filter((r) => URGENT_KINDS.has(str(r.kind))).length, note: "Claims and impersonation first",
    },
    {
      key: "deletions", label: "Deletion requests", count: pendingDeletions.length,
      oldest: oldest(pendingDeletions.map((d) => d.created_at)), note: "Owners can't delete sets themselves",
    },
  ] as Array<{ key: Tab; label: string; count: number; oldest: number | null; urgent?: number; note: string }>).filter((x) => may(NEEDS[x.key]!));
  const waitingTotal = queues.reduce((n, q) => n + q.count, 0);

  // Old links: ?show=unverified / ?show=verified.
  const legacy = sp.show === "unverified" ? "verify" : sp.show === "verified" ? "sets" : sp.show;
  const valid = (["schools", "verify", "reports", "deletions", "sets"] as Tab[]).filter((t) => !NEEDS[t] || may(NEEDS[t]!));
  // With no tab chosen, open the most pressing queue that has something in it.
  const tab: Tab = valid.includes(legacy as Tab)
    ? (legacy as Tab)
    : ((["reports", "deletions", "verify", "schools"] as Tab[]).find((k) => queues.find((q) => q.key === k)?.count) ?? "sets");
  const f = sp.f ?? (sp.show === "verified" ? "verified" : "");
  const q = (sp.q ?? "").trim().toLowerCase();
  const pageNo = Number(sp.page) || 1;
  const sortNewest = sp.sort ? sp.sort === "newest" : tab === "sets";
  const byDate = (key: (r: Row) => unknown) => (a: Row, b: Row) => {
    const d = new Date(str(key(a))).getTime() - new Date(str(key(b))).getTime();
    return sortNewest ? -d : d;
  };
  const match = (text: string) => !q || text.includes(q);
  const setLabel = (s: Row) => `${str(one(s.institution as Row | Row[])?.name)} · ${str(s.name)}`;
  const setHay = (s: Row) => {
    const owner = one(s.owner as Row | Row[]);
    return hay(s.name, one(s.institution as Row | Row[])?.name, owner?.display_name, owner?.email);
  };

  // ------------------------------------------------------------ pieces ---
  const Age = ({ at, prefix = "Waiting" }: { at: unknown; prefix?: string }) => {
    const d = daysSince(at);
    return <Badge tone={ageTone(d)}>{prefix} {ageText(d)}</Badge>;
  };

  /** One expandable row. The summary scans in a line; details open on tap. */
  const Item = ({ title, meta, badges, open, children }: { title: ReactNode; meta: ReactNode; badges: ReactNode; open?: boolean; children: ReactNode }) => (
    <li>
      <details className="group card overflow-hidden p-0" open={open}>
        <summary className="flex cursor-pointer list-none items-start gap-3 px-4 py-3.5 sm:items-center sm:px-5 [&::-webkit-details-marker]:hidden">
          <div className="min-w-0 flex-1">
            <p className="truncate font-display text-[0.95rem] font-semibold">{title}</p>
            <p className="mt-0.5 truncate text-sm text-[var(--color-muted)]">{meta}</p>
            <div className="mt-2 flex flex-wrap gap-1.5 sm:hidden">{badges}</div>
          </div>
          <div className="hidden shrink-0 flex-wrap justify-end gap-1.5 sm:flex">{badges}</div>
          <IconChevron size={16} className="mt-1 shrink-0 rotate-90 text-[var(--color-subtle)] transition group-open:-rotate-90 sm:mt-0" />
        </summary>
        <div className="border-t border-[var(--color-line)] px-4 py-4 sm:px-5">{children}</div>
      </details>
    </li>
  );

  const Empty = ({ children }: { children: ReactNode }) => (
    <p className="card px-5 py-8 text-center text-sm text-[var(--color-muted)]">{children}</p>
  );

  const href = (patch: Partial<PlatformParams>) => {
    const next = new URLSearchParams();
    const merged: PlatformParams = { show: tab, q: sp.q, f: sp.f, sort: sp.sort, page: sp.page, ...patch };
    for (const [k, v] of Object.entries(merged)) if (v) next.set(k, String(v));
    return `/platform/sets?${next.toString()}`;
  };

  const Pager = ({ page, pages, total }: { page: number; pages: number; total: number }) =>
    total ? (
      <nav className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm" aria-label="Pages">
        <span className="text-[var(--color-muted)]">
          {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, total)} of {total}
        </span>
        {pages > 1 ? (
          <span className="flex gap-2">
            {page > 1 ? <Link href={href({ page: String(page - 1) })} className="btn btn-ghost btn-sm">← Previous</Link> : null}
            <span className="self-center text-[var(--color-subtle)]">Page {page} of {pages}</span>
            {page < pages ? <Link href={href({ page: String(page + 1) })} className="btn btn-ghost btn-sm">Next →</Link> : null}
          </span>
        ) : null}
      </nav>
    ) : null;

  const Toolbar = ({ placeholder, filter }: { placeholder: string; filter?: { label: string; all: string; options: Array<{ value: string; label: string }> } }) => (
    <div className="card mb-4 flex flex-col gap-2.5 p-3 sm:flex-row sm:items-center">
      <LiveSearch placeholder={placeholder} className="flex-1" size="sm" />
      {filter ? <LiveSelect name="f" label={filter.label} allLabel={filter.all} options={filter.options} className="sm:w-56" /> : null}
      <LiveSelect
        name="sort" label="Order" allLabel={tab === "sets" ? "Newest first" : "Oldest first"}
        options={[tab === "sets" ? { value: "oldest", label: "Oldest first" } : { value: "newest", label: "Newest first" }]}
        className="sm:w-40"
      />
    </div>
  );

  const setBody = (s: Row) => {
    const req = reqBySet.get(s.id as string);
    const isVerified = s.status === "verified";
    return (
      <div className="space-y-4">
        {req ? (
          <dl className="grid gap-2 rounded-[var(--radius-md)] bg-[var(--color-surface-2)] p-3 text-sm sm:grid-cols-[8rem_1fr]">
            <dt className="text-[var(--color-muted)]">Role in class</dt><dd>{str(req.role_in_set)}</dd>
            <dt className="text-[var(--color-muted)]">Evidence</dt><dd className="whitespace-pre-wrap">{str(req.evidence)}</dd>
            <dt className="text-[var(--color-muted)]">Phone</dt><dd>{str(req.contact_phone) || "—"}</dd>
          </dl>
        ) : !isVerified && may("sets.verify") ? (
          <p className="text-sm text-[var(--color-muted)]">The owner hasn&apos;t asked to be verified. You can still verify once you&apos;re satisfied.</p>
        ) : null}
        {may("sets.manage") ? (
          <div className="flex flex-wrap gap-2">
            <Link href={`/s/${s.id}`} prefetch={false} className="btn btn-primary btn-sm">Open set</Link>
            <Link href={`/s/${s.id}/people`} prefetch={false} className="btn btn-ghost btn-sm">Members</Link>
            <Link href={`/s/${s.id}/admin`} prefetch={false} className="btn btn-ghost btn-sm">Manage set</Link>
          </div>
        ) : null}
        {may("sets.verify") ? <VerifyControls setId={s.id as string} setName={str(s.name)} verified={isVerified} hasRequest={Boolean(req)} /> : null}
        {deletionBySet.has(s.id as string) ? (
          <Link href="/platform/sets?show=deletions" className="inline-block text-sm font-semibold text-[var(--color-critical-ink)]">
            The owner has asked for this set to be deleted →
          </Link>
        ) : null}
        {may("sets.manage") ? (
          <div className="border-t border-[var(--color-line)] pt-3">
            <EditSetForm setId={s.id as string} name={str(s.name)} year={Number(s.graduation_year)} joinPolicy={str(s.join_policy)} discoverable={Boolean(s.discoverable)} />
          </div>
        ) : null}
        {may("sets.manage") || may("sets.delete") ? (
          <div className="border-t border-[var(--color-line)] pt-3">
            <SetAdminTools setId={s.id as string} setName={setLabel(s)} canTransfer={may("sets.manage")} canDelete={may("sets.delete")} />
          </div>
        ) : null}
      </div>
    );
  };

  const setItem = (s: Row, open: boolean) => {
    const owner = one(s.owner as Row | Row[]);
    const req = reqBySet.get(s.id as string);
    const isVerified = s.status === "verified";
    return (
      <Item
        key={s.id as string}
        open={open}
        title={setLabel(s)}
        meta={`${str(owner?.display_name) || (s.owner_id ? "—" : "No owner yet")}${owner?.email ? ` · ${str(owner.email)}` : ""} · ${plural(Number(s.member_count ?? 0), "member")} · ${plural(vouches.get(s.id as string) ?? 0, "vouch", "vouches")}`}
        badges={
          <>
            {isVerified ? <Badge tone="positive">Verified</Badge> : s.status === "rejected" ? <Badge tone="critical">Rejected</Badge> : req ? <Badge tone="info">Asked to verify</Badge> : <Badge>Not asked</Badge>}
            {req && !isVerified ? <Age at={req.created_at} /> : <Badge>Created {formatDate(str(s.created_at))}</Badge>}
            {deletionBySet.has(s.id as string) ? <Badge tone="critical">Delete requested</Badge> : null}
          </>
        }
      >
        {setBody(s)}
      </Item>
    );
  };

  // ------------------------------------------------------------- lists ---
  let list: ReactNode = null;

  if (tab === "verify") {
    const items = unverified
      .filter((s) =>
        f === "requested" ? reqBySet.has(s.id as string)
        : f === "not_requested" ? !reqBySet.has(s.id as string) && s.status !== "rejected"
        : f === "rejected" ? s.status === "rejected" : true)
      .filter((s) => match(setHay(s)))
      // Requests first, then by how long they've waited (or when the set was made).
      .sort((a, b) => {
        const ra = reqBySet.has(a.id as string), rb = reqBySet.has(b.id as string);
        if (ra !== rb) return ra ? -1 : 1;
        return byDate((s) => reqBySet.get(s.id as string)?.created_at ?? s.created_at)(a, b);
      });
    const pg = paginate(items, pageNo);
    list = (
      <>
        <Toolbar
          placeholder="Search set, school or owner…"
          filter={{ label: "Show", all: "All unverified sets", options: [
            { value: "requested", label: "Asked to be verified" },
            { value: "not_requested", label: "Haven't asked" },
            { value: "rejected", label: "Rejected" },
          ] }}
        />
        {pg.total ? <ul className="space-y-2.5">{pg.slice.map((s, i) => setItem(s, i === 0 && pg.page === 1 && reqBySet.has(s.id as string)))}</ul>
          : <Empty>{q || f ? "No sets match." : "Every set is verified."}</Empty>}
        <Pager {...pg} />
      </>
    );
  }

  if (tab === "sets") {
    const items = allSets
      .filter((s) => (f === "verified" ? s.status === "verified" : f === "unverified" ? s.status !== "verified" : f === "delete" ? deletionBySet.has(s.id as string) : true))
      .filter((s) => match(setHay(s)))
      .sort(byDate((s) => s.created_at));
    const pg = paginate(items, pageNo);
    list = (
      <>
        <Toolbar
          placeholder="Search set, school or owner…"
          filter={{ label: "Show", all: "All sets", options: [
            { value: "verified", label: "Verified" },
            { value: "unverified", label: "Not verified" },
            { value: "delete", label: "Deletion requested" },
          ] }}
        />
        {pg.total ? <ul className="space-y-2.5">{pg.slice.map((s) => setItem(s, false))}</ul> : <Empty>No sets match.</Empty>}
        <Pager {...pg} />
      </>
    );
  }

  if (tab === "schools") {
    const reviewed = f === "reviewed";
    const items = (reviewed ? reviewedSchools : pendingSchools)
      .filter((r) => {
        const who = one(r.submitter as Row | Row[]);
        return match(hay(r.name, r.city, r.state, who?.display_name, who?.email));
      })
      .sort(byDate((r) => (reviewed ? r.reviewed_at ?? r.created_at : r.created_at)));
    const pg = paginate(items, pageNo);
    list = (
      <>
        <Toolbar
          placeholder="Search school, town or member…"
          filter={{ label: "Show", all: "Waiting for review", options: [{ value: "reviewed", label: "Already reviewed" }] }}
        />
        {!pg.total ? (
          <Empty>{q ? "No suggestions match." : reviewed ? "Nothing reviewed yet." : "No school suggestions waiting."}</Empty>
        ) : reviewed ? (
          <ul className="card divide-y divide-[var(--color-line)] overflow-hidden p-0">
            {pg.slice.map((r) => {
              const inst = one(r.institution as Row | Row[]);
              return (
                <li key={r.id as string} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                  <div className="min-w-0">
                    <p className="font-display text-sm font-semibold">{str(r.name)}</p>
                    <p className="text-xs text-[var(--color-subtle)]">
                      {r.reviewed_at ? `Reviewed ${formatDate(str(r.reviewed_at))}` : ""}
                      {inst?.name && inst.name !== r.name ? ` · listed as ${str(inst.name)}` : ""}
                      {r.review_note ? ` · ${str(r.review_note)}` : ""}
                    </p>
                  </div>
                  <Badge tone={r.status === "verified" ? "positive" : "critical"}>{r.status === "verified" ? "Added" : "Not added"}</Badge>
                </li>
              );
            })}
          </ul>
        ) : (
          <ul className="space-y-2.5">
            {pg.slice.map((r, i) => {
              const who = one(r.submitter as Row | Row[]);
              const similar = similarSchools(str(r.name), r.city as string | null, schoolList);
              const place = [r.city, r.state].filter(Boolean).map(str).join(", ");
              return (
                <Item
                  key={r.id as string}
                  open={i === 0 && pg.page === 1}
                  title={str(r.name)}
                  meta={`${place || "No town given"} · from ${str(who?.display_name) || "a member"}`}
                  badges={<>{similar.length ? <Badge tone="caution">Possible duplicate</Badge> : <Badge tone="info">Looks new</Badge>}<Age at={r.created_at} /></>}
                >
                  <SchoolSuggestionReview
                    compact
                    suggestion={{
                      id: r.id as string, name: str(r.name), type: str(r.type),
                      city: str(r.city), state: str(r.state),
                      country: (r.country as string | null) ?? null, website: (r.website as string | null) ?? null,
                      foundedYear: (r.founded_year as number | null) ?? null, notes: (r.notes as string | null) ?? null,
                      submittedBy: `${str(who?.display_name) || "A member"}${who?.email ? ` · ${str(who.email)}` : ""}`,
                      submittedOn: formatDate(str(r.created_at)),
                    }}
                    similar={similar}
                  />
                </Item>
              );
            })}
          </ul>
        )}
        <Pager {...pg} />
      </>
    );
  }

  if (tab === "reports") {
    const items = openReports
      .filter((r) => (f ? r.kind === f : true))
      .filter((r) => {
        const who = one(r.reporter as Row | Row[]);
        const set = one(r.sets as Row | Row[]);
        return match(hay(set?.name, one(set?.institution as Row | Row[])?.name, who?.display_name, who?.email, r.details));
      })
      // Ownership claims and impersonation first, then by age.
      .sort((a, b) => {
        const ua = URGENT_KINDS.has(str(a.kind)), ub = URGENT_KINDS.has(str(b.kind));
        if (ua !== ub) return ua ? -1 : 1;
        return byDate((r) => r.created_at)(a, b);
      });
    const pg = paginate(items, pageNo);
    list = (
      <>
        <Toolbar
          placeholder="Search set, school, reporter or details…"
          filter={{ label: "Kind", all: "All kinds", options: Object.entries(KIND_LABEL).map(([value, label]) => ({ value, label })) }}
        />
        {pg.total ? (
          <ul className="space-y-2.5">
            {pg.slice.map((r, i) => {
              const who = one(r.reporter as Row | Row[]);
              const set = one(r.sets as Row | Row[]);
              const inst = one(set?.institution as Row | Row[]);
              return (
                <Item
                  key={r.id as string}
                  open={i === 0 && pg.page === 1}
                  title={`${str(inst?.name)} · ${str(set?.name)}`}
                  meta={`From ${str(who?.display_name) || "—"} · ${str(r.details).slice(0, 90)}`}
                  badges={<><Badge tone={URGENT_KINDS.has(str(r.kind)) ? "critical" : "caution"}>{KIND_LABEL[str(r.kind)] ?? str(r.kind)}</Badge><Age at={r.created_at} /></>}
                >
                  <p className="text-sm text-[var(--color-muted)]">
                    {str(who?.display_name) || "—"}{who?.email ? ` · ${str(who.email)}` : ""}{r.contact ? ` · ${str(r.contact)}` : ""} · {formatDate(str(r.created_at))}
                  </p>
                  <p className="mt-2 whitespace-pre-wrap text-sm">{str(r.details)}</p>
                  <div className="mt-4 border-t border-[var(--color-line)] pt-4">
                    <ReportControls reportId={r.id as string} isClaim={r.kind === "claim_ownership"} setId={r.set_id as string} />
                  </div>
                </Item>
              );
            })}
          </ul>
        ) : (
          <Empty>{q || f ? "No reports match." : "No open reports."}</Empty>
        )}
        <Pager {...pg} />
      </>
    );
  }

  if (tab === "deletions") {
    const history = f === "history";
    const items = (history ? pastDeletions : pendingDeletions)
      .filter((d) => {
        const who = requesters.get(d.requested_by as string);
        return match(hay(d.set_name, d.institution_name, who?.display_name, who?.email, d.reason));
      })
      .sort(byDate((d) => (history ? d.reviewed_at ?? d.created_at : d.created_at)));
    const pg = paginate(items, pageNo);
    const label = (d: Row) => `${d.institution_name ? `${str(d.institution_name)} · ` : ""}${str(d.set_name)}`;
    list = (
      <>
        <Toolbar
          placeholder="Search set, school, owner or reason…"
          filter={{ label: "Show", all: "Waiting for a decision", options: [{ value: "history", label: "History" }] }}
        />
        {!pg.total ? (
          <Empty>{q ? "No requests match." : history ? "No deletion history yet." : "No deletion requests waiting."}</Empty>
        ) : history ? (
          <ul className="card divide-y divide-[var(--color-line)] overflow-hidden p-0">
            {pg.slice.map((d) => (
              <li key={d.id as string} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                <div className="min-w-0">
                  <p className="font-display text-sm font-semibold">{label(d)}</p>
                  <p className="text-xs text-[var(--color-subtle)]">
                    {formatDate(str(d.reviewed_at ?? d.created_at))}{d.review_note ? ` · ${str(d.review_note)}` : ""}
                  </p>
                </div>
                <Badge tone={d.status === "approved" ? "critical" : "default"}>
                  {d.status === "approved" ? "Deleted" : d.status === "declined" ? "Declined" : "Withdrawn"}
                </Badge>
              </li>
            ))}
          </ul>
        ) : (
          <ul className="space-y-2.5">
            {pg.slice.map((d, i) => {
              const who = requesters.get(d.requested_by as string);
              return (
                <Item
                  key={d.id as string}
                  open={i === 0 && pg.page === 1}
                  title={label(d)}
                  meta={`${str(who?.display_name) || "The owner"} · ${str(d.reason).slice(0, 90)}`}
                  badges={<><Badge tone="critical">{plural(Number(d.member_count ?? 0), "member")}</Badge><Age at={d.created_at} /></>}
                >
                  <p className="text-sm text-[var(--color-muted)]">
                    From {str(who?.display_name) || "the owner"}{who?.email ? ` · ${str(who.email)}` : ""} · {formatDate(str(d.created_at))}
                  </p>
                  <p className="mt-2 whitespace-pre-wrap text-sm">{str(d.reason)}</p>
                  <div className="mt-3 border-t border-[var(--color-line)] pt-1">
                    {d.set_id ? <DeletionRequestControls requestId={d.id as string} setId={d.set_id as string} setName={label(d)} /> : null}
                  </div>
                </Item>
              );
            })}
          </ul>
        )}
        <Pager {...pg} />
      </>
    );
  }

  // -------------------------------------------------------------- page ---
  return (
    <PlatformShell
      access={access} active="sets" title="Sets & requests"
      intro={waitingTotal ? `${waitingTotal} item${waitingTotal === 1 ? "" : "s"} waiting across ${queues.filter((x) => x.count).length} queue${queues.filter((x) => x.count).length === 1 ? "" : "s"}.` : "Nothing waiting. All clear."}
      action={
        <div className="flex flex-wrap gap-2">
          <Link href="/platform/sets?show=sets" aria-current={tab === "sets" ? "page" : undefined} className="btn btn-sm btn-ghost">All sets ({allSets.length})</Link>
          {may("sets.create") ? <Link href="/platform/new-set" className="btn btn-sm btn-primary">New set</Link> : null}
        </div>
      }
    >
      {/* Each queue as a tile: how many, the oldest wait, and it's the tab too. */}
      {queues.length ? <nav className="mt-5 grid grid-cols-2 gap-2.5 lg:grid-cols-4" aria-label="Queues">
        {queues.map((qu) => {
          const active = tab === qu.key;
          const stale = qu.oldest != null && qu.oldest >= 7;
          return (
            <Link
              key={qu.key}
              href={`/platform/sets?show=${qu.key}`}
              aria-current={active ? "page" : undefined}
              className={`card card-hover flex flex-col gap-1 p-3.5 transition sm:p-4 ${active ? "!border-[var(--color-brand)] ring-2 ring-[var(--color-brand-soft)]" : ""}`}
            >
              <span className="text-[0.72rem] font-semibold uppercase tracking-[0.08em] text-[var(--color-subtle)]">{qu.label}</span>
              <span className="flex items-baseline gap-2">
                <span className={`tabular font-display text-2xl font-semibold ${qu.count ? "" : "text-[var(--color-subtle)]"}`}>{qu.count}</span>
                {qu.urgent ? <span className="text-xs font-semibold text-[var(--color-critical-ink)]">{qu.urgent} urgent</span> : null}
              </span>
              <span className={`text-xs ${stale ? "font-semibold text-[var(--color-critical-ink)]" : "text-[var(--color-muted)]"}`}>
                {qu.count && qu.oldest != null ? `Oldest waiting ${ageText(qu.oldest)}` : qu.note}
              </span>
            </Link>
          );
        })}
      </nav> : null}

      <section className="mt-6" aria-label={queues.find((x) => x.key === tab)?.label ?? "All sets"}>
        <h2 className="t-h3 mb-3">{queues.find((x) => x.key === tab)?.label ?? "All sets"}</h2>
        {list}
      </section>
    </PlatformShell>
  );
}
