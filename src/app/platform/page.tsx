import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Logo } from "@/components/brand";
import { Badge, Card, SectionHeader } from "@/components/ui";
import { formatDate } from "@/lib/format";
import { REPORT_KINDS } from "@/components/verification/types";
import { DeletionRequestControls, ReportControls, SetAdminTools, VerifyControls } from "@/components/platform/platform-actions";
import { SchoolSuggestionReview, type SimilarSchool } from "@/components/platform/school-suggestion-review";
import { similarSchools } from "@/lib/school-match";

export const metadata = { title: "SetHub admin" };
export const dynamic = "force-dynamic";

type Row = Record<string, unknown>;
const one = <T,>(v: T | T[] | null | undefined) => (Array.isArray(v) ? v[0] : v) ?? null;

/**
 * For accounts in platform_admins only (everyone else gets a 404, and the
 * database refuses their writes regardless). Lists every set so any SetHub
 * admin can verify it directly — no owner request or vouches required.
 */
export default async function PlatformPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const { show } = await searchParams;
  const supabase = await createClient();
  const { data: isAdmin } = await supabase.rpc("am_platform_admin");
  if (!isAdmin) notFound();

  const [{ data: sets }, { data: requests }, { data: reports }, { data: vouchRows }, { data: suggestions }, { data: institutions }, { data: deletions }] = await Promise.all([
    supabase
      .from("sets")
      .select("id, name, status, member_count, created_at, verified_at, owner_id, institution:institutions ( name ), owner:profiles!sets_owner_id_fkey ( display_name, email )")
      .is("archived_at", null)
      .order("created_at", { ascending: false })
      .limit(500),
    supabase
      .from("set_verification_requests")
      .select("id, set_id, role_in_set, evidence, contact_phone, created_at")
      .eq("status", "pending"),
    supabase
      .from("set_reports")
      .select("id, set_id, kind, details, contact, created_at, reporter:profiles!set_reports_reporter_id_fkey ( display_name, email ), sets ( name, institution:institutions ( name ) )")
      .eq("status", "open")
      .order("created_at")
      .limit(100),
    supabase.from("set_vouches").select("set_id"),
    supabase
      .from("school_recommendations")
      .select(
        "id, name, type, city, state, country, website, founded_year, notes, status, created_at, reviewed_at, review_note, submitter:profiles!school_recommendations_submitted_by_fkey ( display_name, email ), institution:institutions ( name )",
      )
      .order("created_at", { ascending: false })
      .limit(200),
    supabase.from("institutions").select("id, name, city, state, type").limit(5000),
    supabase
      .from("set_deletion_requests")
      .select("id, set_id, set_name, institution_name, member_count, reason, status, review_note, created_at, reviewed_at, requested_by")
      .order("created_at", { ascending: false })
      .limit(60),
  ]);

  const reqBySet = new Map((requests ?? []).map((r) => [r.set_id as string, r]));
  const vouches = new Map<string, number>();
  for (const v of vouchRows ?? []) vouches.set(v.set_id as string, (vouches.get(v.set_id as string) ?? 0) + 1);

  const all = (sets ?? []) as Row[];
  const unverified = all
    .filter((s) => s.status !== "verified")
    // Sets that asked to be verified first, then newest.
    .sort((a, b) => Number(reqBySet.has(b.id as string)) - Number(reqBySet.has(a.id as string)));
  const verified = all.filter((s) => s.status === "verified");
  const kindLabel = (k: string) => REPORT_KINDS.find((x) => x.value === k)?.label ?? k;

  const pendingSchools = (suggestions ?? []).filter((r) => r.status === "pending" || r.status === "unverified");
  const reviewedSchools = (suggestions ?? []).filter((r) => r.status === "verified" || r.status === "rejected").slice(0, 30);
  const schoolList = (institutions ?? []) as SimilarSchool[];

  const pendingDeletions = (deletions ?? []).filter((d) => d.status === "pending");
  // requested_by points at auth.users, so look the requesters' names up separately.
  const requesterIds = [...new Set(pendingDeletions.map((d) => d.requested_by as string).filter(Boolean))];
  const { data: requesterRows } = requesterIds.length
    ? await supabase.from("profiles").select("id, display_name, email").in("id", requesterIds)
    : { data: [] as Row[] };
  const requesters = new Map((requesterRows ?? []).map((r) => [r.id as string, r as Row]));
  const pastDeletions = (deletions ?? []).filter((d) => d.status !== "pending").slice(0, 30);
  const deletionBySet = new Set(pendingDeletions.map((d) => d.set_id as string));

  const tab =
    show === "verified" ? "verified" : show === "reports" ? "reports" : show === "schools" ? "schools" : show === "deletions" ? "deletions" : "unverified";
  const tabs = [
    { key: "schools", label: `School suggestions (${pendingSchools.length})`, href: "/platform?show=schools" },
    { key: "unverified", label: `To verify (${unverified.length})`, href: "/platform" },
    { key: "verified", label: `Verified (${verified.length})`, href: "/platform?show=verified" },
    { key: "reports", label: `Reports & claims (${reports?.length ?? 0})`, href: "/platform?show=reports" },
    { key: "deletions", label: `Deletion requests (${pendingDeletions.length})`, href: "/platform?show=deletions" },
  ];

  const setCard = (s: Row) => {
    const inst = one(s.institution as Row | Row[]);
    const owner = one(s.owner as Row | Row[]);
    const req = reqBySet.get(s.id as string) as Row | undefined;
    const isVerified = s.status === "verified";
    return (
      <Card key={s.id as string}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-display font-semibold">{String(inst?.name ?? "")} · {String(s.name ?? "")}</p>
            <p className="text-sm text-[var(--color-muted)]">
              Owner: {String(owner?.display_name ?? "—")}{owner?.email ? ` · ${String(owner.email)}` : ""}
            </p>
            <p className="text-sm text-[var(--color-muted)]">
              {String(s.member_count ?? 0)} members · {vouches.get(s.id as string) ?? 0} vouches · created {formatDate(String(s.created_at))}
              {isVerified && s.verified_at ? ` · verified ${formatDate(String(s.verified_at))}` : ""}
            </p>
          </div>
          {isVerified ? <Badge tone="positive">Verified</Badge> : req ? <Badge tone="info">Requested {formatDate(String(req.created_at))}</Badge> : s.status === "rejected" ? <Badge tone="critical">Rejected</Badge> : <Badge tone="caution">No request yet</Badge>}
        </div>
        {req ? (
          <dl className="mt-4 grid gap-2 rounded-[var(--radius-md)] bg-[var(--color-surface-2)] p-3 text-sm sm:grid-cols-[8rem_1fr]">
            <dt className="text-[var(--color-muted)]">Role in class</dt><dd>{String(req.role_in_set)}</dd>
            <dt className="text-[var(--color-muted)]">Evidence</dt><dd className="whitespace-pre-wrap">{String(req.evidence)}</dd>
            <dt className="text-[var(--color-muted)]">Phone</dt><dd>{(req.contact_phone as string | null) ?? "—"}</dd>
          </dl>
        ) : null}
        <div className="mt-4 border-t border-[var(--color-line)] pt-4">
          <VerifyControls setId={s.id as string} setName={String(s.name)} verified={isVerified} hasRequest={Boolean(req)} />
        </div>
        <div className="mt-4 border-t border-[var(--color-line)] pt-4">
          {deletionBySet.has(s.id as string) ? (
            <Link href="/platform?show=deletions" className="mb-3 inline-block text-sm font-semibold text-[var(--color-critical-ink)]">
              The owner has asked for this set to be deleted →
            </Link>
          ) : null}
          <SetAdminTools setId={s.id as string} setName={`${String(inst?.name ?? "")} · ${String(s.name ?? "")}`} />
        </div>
      </Card>
    );
  };

  return (
    <div className="mx-auto min-h-dvh max-w-[60rem] px-5 py-8">
      <div className="flex items-center justify-between gap-3">
        <Logo href="/app" />
        <Link href="/app?switch=1" className="btn btn-quiet btn-sm">← My communities</Link>
      </div>
      <h1 className="t-h1 mt-8">SetHub admin</h1>
      <p className="t-lead mt-2">
        Visible only to SetHub admins. Add schools members suggest, then verify sets once you&apos;re satisfied the
        owner represents the class. A request from the owner and classmates&apos; vouches help, but neither is required.
      </p>
      {pendingSchools.length && tab !== "schools" ? (
        <Link href="/platform?show=schools" className="mt-4 inline-flex items-center gap-2 rounded-full bg-[var(--color-caution-soft)] px-3.5 py-1.5 text-sm font-semibold text-[var(--color-caution-ink)]">
          {pendingSchools.length} school suggestion{pendingSchools.length === 1 ? "" : "s"} waiting →
        </Link>
      ) : null}
      {pendingDeletions.length && tab !== "deletions" ? (
        <Link href="/platform?show=deletions" className="mt-4 ml-2 inline-flex items-center gap-2 rounded-full bg-[var(--color-critical-soft)] px-3.5 py-1.5 text-sm font-semibold text-[var(--color-critical-ink)]">
          {pendingDeletions.length} deletion request{pendingDeletions.length === 1 ? "" : "s"} waiting →
        </Link>
      ) : null}

      <nav className="mt-6 flex flex-wrap gap-2" aria-label="Sections">
        {tabs.map((t) => (
          <Link key={t.key} href={t.href} aria-current={tab === t.key ? "page" : undefined}
            className={`btn btn-sm ${tab === t.key ? "btn-primary" : "btn-ghost"}`}>
            {t.label}
          </Link>
        ))}
      </nav>

      <section className="mt-6 space-y-4">
        {tab === "unverified" ? (
          unverified.length ? unverified.map(setCard) : <p className="text-sm text-[var(--color-muted)]">Every set is verified.</p>
        ) : null}

        {tab === "verified" ? (
          verified.length ? verified.map(setCard) : <p className="text-sm text-[var(--color-muted)]">No verified sets yet.</p>
        ) : null}

        {tab === "schools" ? (
          <>
            <SectionHeader title="Waiting for review" hint="Approving adds the school to the directory straight away" />
            {!pendingSchools.length ? <p className="text-sm text-[var(--color-muted)]">No school suggestions waiting.</p> : null}
            {pendingSchools.map((r) => {
              const who = one(r.submitter as Row | Row[]);
              return (
                <Card key={r.id as string}>
                  <SchoolSuggestionReview
                    suggestion={{
                      id: r.id as string,
                      name: r.name as string,
                      type: r.type as string,
                      city: (r.city as string | null) ?? "",
                      state: (r.state as string | null) ?? "",
                      country: (r.country as string | null) ?? null,
                      website: (r.website as string | null) ?? null,
                      foundedYear: (r.founded_year as number | null) ?? null,
                      notes: (r.notes as string | null) ?? null,
                      submittedBy: `${String(who?.display_name ?? "A member")}${who?.email ? ` · ${String(who.email)}` : ""}`,
                      submittedOn: formatDate(r.created_at as string),
                    }}
                    similar={similarSchools(r.name as string, r.city as string | null, schoolList)}
                  />
                </Card>
              );
            })}

            {reviewedSchools.length ? (
              <div className="pt-6">
                <SectionHeader title="Recently reviewed" />
                <ul className="card divide-y divide-[var(--color-line)] overflow-hidden p-0">
                  {reviewedSchools.map((r) => {
                    const inst = one(r.institution as Row | Row[]);
                    return (
                      <li key={r.id as string} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                        <div className="min-w-0">
                          <p className="font-display text-sm font-semibold">{r.name as string}</p>
                          <p className="text-xs text-[var(--color-subtle)]">
                            {r.reviewed_at ? `Reviewed ${formatDate(r.reviewed_at as string)}` : ""}
                            {inst?.name && inst.name !== r.name ? ` · listed as ${String(inst.name)}` : ""}
                            {r.review_note ? ` · ${r.review_note as string}` : ""}
                          </p>
                        </div>
                        <Badge tone={r.status === "verified" ? "positive" : "critical"}>
                          {r.status === "verified" ? "Added" : "Not added"}
                        </Badge>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : null}
          </>
        ) : null}

        {tab === "deletions" ? (
          <>
            <SectionHeader title="Waiting for a decision" hint="Owners can't delete a set themselves" />
            {!pendingDeletions.length ? <p className="text-sm text-[var(--color-muted)]">No deletion requests waiting.</p> : null}
            {pendingDeletions.map((d) => {
              const who = requesters.get(d.requested_by as string) ?? null;
              const label = `${d.institution_name ? `${String(d.institution_name)} · ` : ""}${String(d.set_name)}`;
              return (
                <Card key={d.id as string}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <p className="font-display font-semibold">{label}</p>
                    <Badge tone="critical">Delete requested</Badge>
                  </div>
                  <p className="mt-1 text-sm text-[var(--color-muted)]">
                    From {String(who?.display_name ?? "the owner")}{who?.email ? ` · ${String(who.email)}` : ""} · {String(d.member_count ?? 0)} members · {formatDate(d.created_at as string)}
                  </p>
                  <p className="mt-3 whitespace-pre-wrap text-sm">{d.reason as string}</p>
                  <div className="mt-4 border-t border-[var(--color-line)] pt-2">
                    {d.set_id ? <DeletionRequestControls requestId={d.id as string} setId={d.set_id as string} setName={label} /> : null}
                  </div>
                </Card>
              );
            })}

            {pastDeletions.length ? (
              <div className="pt-6">
                <SectionHeader title="History" />
                <ul className="card divide-y divide-[var(--color-line)] overflow-hidden p-0">
                  {pastDeletions.map((d) => (
                    <li key={d.id as string} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                      <div className="min-w-0">
                        <p className="font-display text-sm font-semibold">
                          {d.institution_name ? `${String(d.institution_name)} · ` : ""}{String(d.set_name)}
                        </p>
                        <p className="text-xs text-[var(--color-subtle)]">
                          {formatDate((d.reviewed_at ?? d.created_at) as string)}
                          {d.review_note ? ` · ${String(d.review_note)}` : ""}
                        </p>
                      </div>
                      <Badge tone={d.status === "approved" ? "critical" : "default"}>
                        {d.status === "approved" ? "Deleted" : d.status === "declined" ? "Declined" : "Withdrawn"}
                      </Badge>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </>
        ) : null}

        {tab === "reports" ? (
          <>
            <SectionHeader title="Open reports & claims" />
            {!reports?.length ? <p className="text-sm text-[var(--color-muted)]">No open reports.</p> : null}
            {(reports ?? []).map((r) => {
              const who = one(r.reporter as Row | Row[]);
              const set = one(r.sets as Row | Row[]);
              const inst = one(set?.institution as Row | Row[]);
              return (
                <Card key={r.id as string}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <p className="font-display font-semibold">{String(inst?.name ?? "")} · {String(set?.name ?? "")}</p>
                    <Badge tone={r.kind === "claim_ownership" || r.kind === "impersonation" ? "critical" : "caution"}>{kindLabel(r.kind as string)}</Badge>
                  </div>
                  <p className="mt-1 text-sm text-[var(--color-muted)]">
                    From {String(who?.display_name ?? "—")} · {String(who?.email ?? "")}{r.contact ? ` · ${r.contact as string}` : ""} · {formatDate(r.created_at as string)}
                  </p>
                  <p className="mt-3 whitespace-pre-wrap text-sm">{r.details as string}</p>
                  <div className="mt-4 border-t border-[var(--color-line)] pt-4">
                    <ReportControls reportId={r.id as string} isClaim={r.kind === "claim_ownership"} setId={r.set_id as string} />
                  </div>
                </Card>
              );
            })}
          </>
        ) : null}
      </section>
    </div>
  );
}
