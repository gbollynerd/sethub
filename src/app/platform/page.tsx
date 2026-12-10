import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { Logo } from "@/components/brand";
import { Badge, Card, SectionHeader } from "@/components/ui";
import { formatDate } from "@/lib/format";
import { REPORT_KINDS } from "@/components/verification/types";

export const metadata = { title: "SetHub admin · Verification" };
export const dynamic = "force-dynamic";

type Row = Record<string, unknown>;
const one = <T,>(v: T | T[] | null | undefined) => (Array.isArray(v) ? v[0] : v) ?? null;

/**
 * SetHub-staff only (platform_admins). Review verification requests, resolve
 * reports/claims, and move a set to its rightful organiser.
 */
export default async function PlatformPage({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  const { error: flashError, ok } = await searchParams;
  const supabase = await createClient();
  const { data: isAdmin } = await supabase.rpc("am_platform_admin");
  if (!isAdmin) notFound();

  const [{ data: requests }, { data: reports }] = await Promise.all([
    supabase
      .from("set_verification_requests")
      .select("id, set_id, role_in_set, evidence, contact_phone, created_at, profiles!set_verification_requests_submitted_by_fkey ( display_name, email ), sets ( name, member_count, created_at, institution:institutions ( name ) )")
      .eq("status", "pending")
      .order("created_at")
      .limit(100),
    supabase
      .from("set_reports")
      .select("id, set_id, kind, details, contact, created_at, profiles!set_reports_reporter_id_fkey ( display_name, email ), sets ( name, institution:institutions ( name ) )")
      .eq("status", "open")
      .order("created_at")
      .limit(100),
  ]);

  const setIds = Array.from(new Set([...(requests ?? []), ...(reports ?? [])].map((r) => r.set_id as string)));
  const { data: vouchRows } = setIds.length
    ? await supabase.from("set_vouches").select("set_id").in("set_id", setIds)
    : { data: [] as Row[] };
  const vouches = new Map<string, number>();
  for (const v of vouchRows ?? []) vouches.set(v.set_id as string, (vouches.get(v.set_id as string) ?? 0) + 1);

  async function review(formData: FormData) {
    "use server";
    const sb = await createClient();
    const approve = formData.get("decision") === "approve";
    const note = String(formData.get("note") ?? "").trim();
    if (!approve && note.length < 5) {
      redirect(`/platform?error=${encodeURIComponent("Tell the owner what's missing when you reject.")}`);
    }
    const { error } = await sb.rpc("review_set_verification", { p_request: String(formData.get("id")), p_approve: approve, p_note: note || null });
    revalidatePath("/platform");
    redirect(error ? `/platform?error=${encodeURIComponent(error.message)}` : `/platform?ok=${approve ? "approved" : "rejected"}`);
  }

  async function resolve(formData: FormData) {
    "use server";
    const sb = await createClient();
    const { error } = await sb.rpc("resolve_set_report", {
      p_report: String(formData.get("id")),
      p_status: formData.get("decision") === "dismiss" ? "dismissed" : "resolved",
      p_note: String(formData.get("note") ?? "").trim() || null,
    });
    revalidatePath("/platform");
    redirect(error ? `/platform?error=${encodeURIComponent(error.message)}` : "/platform?ok=report");
  }

  async function transfer(formData: FormData) {
    "use server";
    const sb = await createClient();
    const { error } = await sb.rpc("platform_transfer_set", {
      p_set: String(formData.get("set_id")),
      p_to_membership: String(formData.get("membership_id")).trim(),
      p_reason: String(formData.get("reason") ?? "").trim(),
    });
    revalidatePath("/platform");
    redirect(error ? `/platform?error=${encodeURIComponent(error.message)}` : "/platform?ok=transferred");
  }

  const kindLabel = (k: string) => REPORT_KINDS.find((x) => x.value === k)?.label ?? k;

  return (
    <div className="mx-auto min-h-dvh max-w-[60rem] px-5 py-8">
      <Logo href="/app" />
      <h1 className="t-h1 mt-8">Set verification</h1>
      <p className="t-lead mt-2">Only SetHub admins can see this page.</p>

      {flashError ? <p className="mt-5 rounded-[var(--radius-md)] bg-[var(--color-critical-soft)] p-3 text-sm text-[var(--color-critical-ink)]">{flashError}</p> : null}
      {ok ? <p className="mt-5 rounded-[var(--radius-md)] bg-[var(--color-positive-soft)] p-3 text-sm text-[var(--color-positive-ink)]">Done.</p> : null}

      <section className="mt-8">
        <SectionHeader title={`Verification requests (${requests?.length ?? 0})`} hint="Oldest first" />
        {!requests?.length ? <p className="text-sm text-[var(--color-muted)]">Nothing waiting.</p> : null}
        <div className="space-y-4">
          {(requests ?? []).map((r) => {
            const who = one(r.profiles as Row | Row[]);
            const set = one(r.sets as Row | Row[]);
            const inst = one(set?.institution as Row | Row[]);
            return (
              <Card key={r.id as string}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-display font-semibold">{String(inst?.name ?? "")} · {String(set?.name ?? "")}</p>
                    <p className="text-sm text-[var(--color-muted)]">
                      {String(set?.member_count ?? 0)} members · {vouches.get(r.set_id as string) ?? 0} vouches · created {formatDate(String(set?.created_at ?? r.created_at))}
                    </p>
                  </div>
                  <Badge tone="info">Requested {formatDate(r.created_at as string)}</Badge>
                </div>
                <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-[9rem_1fr]">
                  <dt className="text-[var(--color-muted)]">Owner</dt><dd>{String(who?.display_name ?? "—")} · {String(who?.email ?? "")}</dd>
                  <dt className="text-[var(--color-muted)]">Role in class</dt><dd>{r.role_in_set as string}</dd>
                  <dt className="text-[var(--color-muted)]">Evidence</dt><dd className="whitespace-pre-wrap">{r.evidence as string}</dd>
                  <dt className="text-[var(--color-muted)]">Phone</dt><dd>{(r.contact_phone as string | null) ?? "—"}</dd>
                </dl>
                <form action={review} className="mt-4 flex flex-col gap-2 border-t border-[var(--color-line)] pt-4 sm:flex-row sm:items-center">
                  <input type="hidden" name="id" value={r.id as string} />
                  <input name="note" maxLength={1000} className="field flex-1" placeholder="Note to the owner (required when rejecting)" />
                  <div className="flex gap-2">
                    <button name="decision" value="reject" className="btn btn-ghost btn-sm">Reject</button>
                    <button name="decision" value="approve" className="btn btn-primary btn-sm">Verify</button>
                  </div>
                </form>
              </Card>
            );
          })}
        </div>
      </section>

      <section className="mt-10">
        <SectionHeader title={`Reports & claims (${reports?.length ?? 0})`} />
        {!reports?.length ? <p className="text-sm text-[var(--color-muted)]">No open reports.</p> : null}
        <div className="space-y-4">
          {(reports ?? []).map((r) => {
            const who = one(r.profiles as Row | Row[]);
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
                <form action={resolve} className="mt-4 flex flex-col gap-2 border-t border-[var(--color-line)] pt-4 sm:flex-row sm:items-center">
                  <input type="hidden" name="id" value={r.id as string} />
                  <input name="note" maxLength={1000} className="field flex-1" placeholder="What you did (kept on record)" />
                  <div className="flex gap-2">
                    <button name="decision" value="dismiss" className="btn btn-ghost btn-sm">Dismiss</button>
                    <button name="decision" value="resolve" className="btn btn-primary btn-sm">Mark resolved</button>
                  </div>
                </form>
                {r.kind === "claim_ownership" ? (
                  <details className="mt-3">
                    <summary className="cursor-pointer text-sm font-medium text-[var(--color-brand-dark)]">Hand this set to someone else</summary>
                    <form action={transfer} className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
                      <input type="hidden" name="set_id" value={r.set_id as string} />
                      <input name="membership_id" required pattern="[0-9a-fA-F-]{36}" className="field" placeholder="New owner's membership ID" />
                      <input name="reason" required minLength={5} maxLength={300} className="field" placeholder="Reason (kept on record)" />
                      <button className="btn btn-primary btn-sm">Transfer</button>
                    </form>
                    <p className="mt-1.5 text-xs text-[var(--color-subtle)]">They must have joined the set. Their membership ID is the last part of their profile URL.</p>
                  </details>
                ) : null}
              </Card>
            );
          })}
        </div>
      </section>
    </div>
  );
}
