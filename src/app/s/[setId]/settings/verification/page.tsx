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

  return (
    <div className="mx-auto max-w-[76rem] space-y-6">
      <PageHeader
        eyebrow={ws.set.name}
        title="Verification"
        description="Verification confirms that the people running this set represent the class. Dues and fundraising are available after verification."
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
              <li>• SetHub verifies the set, usually after {ws.isOwner ? "you request it below" : "its owner asks for it"}.</li>
            </ul>
            <p className="mt-4 text-sm text-[var(--color-muted)]">
              {vouches === 0
                ? "No classmates have vouched yet."
                : `${vouches} classmate${vouches === 1 ? " has" : "s have"} vouched for this set.`}{" "}
              Vouches are optional. SetHub can verify a set without them.
            </p>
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
            hint={state.request?.status === "pending" ? `Sent ${formatDate(state.request.created_at)}. You can update it while it's in review.` : undefined}
          />
          <RequestVerificationForm setId={setId} state={state} />
          <p className="mt-4 text-xs text-[var(--color-subtle)]">
            Optional: classmates can vouch for you under Settings → Verification. It helps, but isn&apos;t required.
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
