import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Logo } from "@/components/brand";
import { Badge, Card, SectionHeader } from "@/components/ui";
import { formatDate } from "@/lib/format";
import { REPORT_KINDS } from "@/components/verification/types";
import { ReportControls, VerifyControls } from "@/components/platform/platform-actions";

export const metadata = { title: "SetHub admin · Verification" };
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

  const [{ data: sets }, { data: requests }, { data: reports }, { data: vouchRows }] = await Promise.all([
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

  const tab = show === "verified" ? "verified" : show === "reports" ? "reports" : "unverified";
  const tabs = [
    { key: "unverified", label: `To verify (${unverified.length})`, href: "/platform" },
    { key: "verified", label: `Verified (${verified.length})`, href: "/platform?show=verified" },
    { key: "reports", label: `Reports & claims (${reports?.length ?? 0})`, href: "/platform?show=reports" },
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
      </Card>
    );
  };

  return (
    <div className="mx-auto min-h-dvh max-w-[60rem] px-5 py-8">
      <div className="flex items-center justify-between gap-3">
        <Logo href="/app" />
        <Link href="/app?switch=1" className="btn btn-quiet btn-sm">← My communities</Link>
      </div>
      <h1 className="t-h1 mt-8">Set verification</h1>
      <p className="t-lead mt-2">
        Visible only to SetHub admins. Verify a set once you&apos;re satisfied the owner represents the class. A request
        from the owner and classmates&apos; vouches help, but neither is required.
      </p>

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
