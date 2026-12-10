import { createClient } from "@/lib/supabase/server";
import { can, getWorkspace } from "@/lib/workspace";
import { Badge, Card, PageHeader, SectionHeader } from "@/components/ui";
import { Alert } from "@/components/forms";
import { formatDate } from "@/lib/format";
import { RequestVerificationForm, VouchControl } from "@/components/verification/verification-panel";
import { ReportSetForm } from "@/components/verification/report-form";
import type { VerificationState } from "@/components/verification/types";

export const metadata = { title: "Verification" };
export const dynamic = "force-dynamic";

const STATUS: Record<VerificationState["status"], { label: string; tone: "positive" | "caution" | "critical" | "info" }> = {
  verified: { label: "Verified", tone: "positive" },
  in_review: { label: "In review", tone: "info" },
  unverified: { label: "Unverified", tone: "caution" },
  rejected: { label: "Needs more information", tone: "critical" },
};

export default async function VerificationPage({ params }: { params: Promise<{ setId: string }> }) {
  const { setId } = await params;
  const ws = await getWorkspace(setId);
  const supabase = await createClient();
  const { data } = await supabase.rpc("set_verification_state", { p_set: setId });
  const state = (data ?? { status: "unverified" }) as VerificationState;
  const isManager = ws.isOwner || can(ws, "settings.manage");
  const meta = STATUS[state.status];
  const vouches = state.vouches ?? 0;
  const suggested = state.vouches_suggested ?? 5;

  return (
    <div className="mx-auto max-w-[44rem] space-y-6">
      <PageHeader
        eyebrow={ws.set.name}
        title="Verification"
        description="Verification confirms that the people running this set really represent the class — so classmates can trust where their dues go."
      />

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="t-eyebrow">Status</p>
            <p className="mt-1 font-display text-lg font-semibold">{meta.label}</p>
            {state.status === "verified" && state.verified_at ? (
              <p className="text-sm text-[var(--color-muted)]">Verified by SetHub on {formatDate(state.verified_at)}.</p>
            ) : null}
          </div>
          <Badge tone={meta.tone}>{meta.label}</Badge>
        </div>

        {state.status !== "verified" ? (
          <>
            <ul className="mt-5 space-y-2 border-t border-[var(--color-line)] pt-4 text-sm text-[var(--color-muted)]">
              <li>• Chat, events, profiles and polls work as normal.</li>
              <li>• <strong className="text-[var(--color-ink)]">Dues and fundraising stay locked</strong> until SetHub verifies the set.</li>
              <li>• Members see an “Unverified” label, and anyone can report or claim the set.</li>
            </ul>
            <div className="mt-5">
              <div className="flex items-center justify-between text-xs text-[var(--color-muted)]">
                <span>Classmates who&apos;ve vouched</span>
                <span>{vouches} of {suggested} suggested</span>
              </div>
              <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[var(--color-surface-2)]">
                <div className="h-full rounded-full bg-[var(--color-brand)]" style={{ width: `${Math.min(100, (vouches / suggested) * 100)}%` }} />
              </div>
            </div>
          </>
        ) : null}

        {isManager && state.status === "rejected" && state.note ? (
          <div className="mt-4"><Alert tone="error">SetHub said: {state.note}</Alert></div>
        ) : null}
        {isManager && (state.open_reports ?? 0) > 0 ? (
          <div className="mt-4">
            <Alert tone="info">
              {state.open_reports} report{state.open_reports === 1 ? " has" : "s have"} been made about this set. SetHub reviews these alongside your request.
            </Alert>
          </div>
        ) : null}
      </Card>

      {ws.isOwner && state.status !== "verified" ? (
        <Card>
          <SectionHeader
            title={state.status === "in_review" ? "Your request" : "Request verification"}
            hint={state.request?.status === "pending" ? `Sent ${formatDate(state.request.created_at)} — you can update it while it's in review` : "Takes two minutes"}
          />
          <RequestVerificationForm setId={setId} state={state} />
          <p className="mt-4 text-xs text-[var(--color-subtle)]">
            Tip: ask a few classmates to open Settings → Verification and vouch for the set. It speeds things up.
          </p>
        </Card>
      ) : null}

      {!ws.isOwner && state.status !== "verified" ? (
        <Card>
          <SectionHeader title="Vouch for this set" />
          <VouchControl setId={setId} state={state} />
        </Card>
      ) : null}

      {!ws.isOwner ? (
        <Card>
          <SectionHeader title="Report a problem or claim this set" hint="Goes privately to the SetHub team, not to the set's admins" />
          <ReportSetForm setId={setId} defaultKind={state.status === "verified" ? "other" : "claim_ownership"} />
        </Card>
      ) : null}
    </div>
  );
}
