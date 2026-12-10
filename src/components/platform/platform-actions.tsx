"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Spinner } from "@/components/forms";

function useAction() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const run = (fn: () => PromiseLike<{ error: { message: string } | null }>, ok: string) =>
    start(async () => {
      setError(null);
      const { error: e } = await fn();
      if (e) return setError(e.message);
      setDone(ok);
      router.refresh();
    });
  return { pending, error, done, run };
}

/**
 * Verify / reject / remove verification. Buttons are type="button" and the
 * note box doesn't submit on Enter, so a stray Enter can never reject a set
 * (that's what happened to the first Mayflower request).
 */
export function VerifyControls({
  setId, setName, verified, hasRequest,
}: { setId: string; setName: string; verified: boolean; hasRequest: boolean }) {
  const [note, setNote] = useState("");
  const { pending, error, done, run } = useAction();
  const supabase = createClient();

  const verify = () =>
    run(() => supabase.rpc("platform_set_verification", { p_set: setId, p_verified: true, p_note: note.trim() || null }), `${setName} is verified.`);

  const unverify = () => {
    if (note.trim().length < 5) {
      run(async () => ({ error: { message: hasRequest && !verified ? "Tell the owner what's missing (at least 5 characters) before rejecting." : "Add a note saying why (at least 5 characters)." } }), "");
      return;
    }
    const msg = verified
      ? `Remove verification from ${setName}? Dues and fundraising lock again until it's re-verified.`
      : `Reject ${setName}'s verification request? The owner sees your note and can try again.`;
    if (!window.confirm(msg)) return;
    run(() => supabase.rpc("platform_set_verification", { p_set: setId, p_verified: false, p_note: note.trim() }), verified ? "Verification removed." : "Request rejected.");
  };

  if (done) return <p className="text-sm font-medium text-[var(--color-positive-ink)]">{done}</p>;

  return (
    <div className="space-y-2">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <input
          className="field flex-1" maxLength={1000} value={note}
          onChange={(e) => setNote(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }}
          placeholder={verified ? "Reason (required to remove verification)" : "Note to the owner (optional when verifying)"}
          aria-label="Note"
        />
        <div className="flex gap-2">
          {verified ? (
            <button type="button" onClick={unverify} disabled={pending} className="btn btn-ghost btn-sm text-[var(--color-critical-ink)]">
              {pending ? <Spinner /> : "Remove verification"}
            </button>
          ) : (
            <>
              <button type="button" onClick={verify} disabled={pending} className="btn btn-primary btn-sm">
                {pending ? <Spinner /> : "Verify"}
              </button>
              {hasRequest ? (
                <button type="button" onClick={unverify} disabled={pending} className="btn btn-quiet btn-sm text-[var(--color-critical-ink)]">
                  Reject…
                </button>
              ) : null}
            </>
          )}
        </div>
      </div>
      {error ? <p className="text-xs text-[var(--color-critical-ink)]" role="alert">{error}</p> : null}
    </div>
  );
}

export function ReportControls({ reportId, isClaim, setId }: { reportId: string; isClaim: boolean; setId: string }) {
  const [note, setNote] = useState("");
  const [membershipId, setMembershipId] = useState("");
  const [reason, setReason] = useState("");
  const { pending, error, done, run } = useAction();
  const supabase = createClient();

  if (done) return <p className="text-sm font-medium text-[var(--color-positive-ink)]">{done}</p>;

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <input
          className="field flex-1" maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }}
          placeholder="What you did (kept on record)" aria-label="Resolution note"
        />
        <div className="flex gap-2">
          <button type="button" disabled={pending} className="btn btn-ghost btn-sm"
            onClick={() => run(() => supabase.rpc("resolve_set_report", { p_report: reportId, p_status: "dismissed", p_note: note.trim() || null }), "Dismissed.")}>
            Dismiss
          </button>
          <button type="button" disabled={pending} className="btn btn-primary btn-sm"
            onClick={() => run(() => supabase.rpc("resolve_set_report", { p_report: reportId, p_status: "resolved", p_note: note.trim() || null }), "Resolved.")}>
            Mark resolved
          </button>
        </div>
      </div>
      {isClaim ? (
        <details>
          <summary className="cursor-pointer text-sm font-medium text-[var(--color-brand-dark)]">Hand this set to someone else</summary>
          <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
            <input className="field" value={membershipId} onChange={(e) => setMembershipId(e.target.value.trim())} placeholder="New owner's membership ID" aria-label="New owner's membership ID" />
            <input className="field" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason (kept on record)" aria-label="Reason" />
            <button type="button" disabled={pending} className="btn btn-primary btn-sm"
              onClick={() => {
                if (!/^[0-9a-f-]{36}$/i.test(membershipId)) return run(async () => ({ error: { message: "Paste the new owner's membership ID (from their profile URL)." } }), "");
                if (reason.trim().length < 5) return run(async () => ({ error: { message: "Record why the set is moving." } }), "");
                if (!window.confirm("Transfer ownership of this set? The current owner loses the Owner role.")) return;
                run(() => supabase.rpc("platform_transfer_set", { p_set: setId, p_to_membership: membershipId, p_reason: reason.trim() }), "Ownership transferred.");
              }}>
              Transfer
            </button>
          </div>
          <p className="mt-1.5 text-xs text-[var(--color-subtle)]">They must have joined the set. Their membership ID is the last part of their profile URL.</p>
        </details>
      ) : null}
      {error ? <p className="text-xs text-[var(--color-critical-ink)]" role="alert">{error}</p> : null}
    </div>
  );
}
