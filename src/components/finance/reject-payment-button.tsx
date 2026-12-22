"use client";

import { CharCount } from "@/components/char-count";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Spinner } from "@/components/forms";
import { IconClose } from "@/components/icons";

/**
 * Rejects a recorded payment with a reason the member sees (e.g. "No transfer
 * found for this reference"). The member is notified; nothing reaches the ledger.
 */
export function RejectPaymentButton({ paymentId }: { paymentId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const reject = () => {
    if (reason.trim().length < 5) return setError("Tell the member why (at least 5 characters).");
    start(async () => {
      setError(null);
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      const { error: e } = await supabase
        .from("payments")
        .update({
          status: "failed",
          rejected_reason: reason.trim(),
          confirmed_by: user?.id ?? null,
          confirmed_at: new Date().toISOString(),
        })
        .eq("id", paymentId)
        .select("id")
        .single();
      if (e) return setError("Couldn't reject it. You may not have permission, or it changed. Refresh and try again.");
      setOpen(false);
      router.refresh();
    });
  };

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="btn btn-quiet btn-sm whitespace-nowrap text-[var(--color-critical-ink)]">
        <IconClose size={14} /> Reject
      </button>
    );
  }

  return (
    <div className="w-full space-y-2 rounded-[var(--radius-md)] border border-[var(--color-line)] p-3 sm:max-w-md">
      <label className="field-label" htmlFor={`reject-${paymentId}`}>Why are you rejecting it? The member sees this.</label>
      <textarea
        id={`reject-${paymentId}`} className="field" rows={2} maxLength={300} autoFocus value={reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder="No transfer found with this reference on the statement."
      />
      <CharCount length={reason.length} max={300} />
      {error ? <p role="alert" className="text-xs text-[var(--color-critical-ink)]">{error}</p> : null}
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={reject} disabled={pending} className="btn btn-danger btn-sm">
          {pending ? <Spinner /> : null} Reject payment
        </button>
        <button type="button" onClick={() => { setOpen(false); setError(null); }} disabled={pending} className="btn btn-quiet btn-sm">
          Cancel
        </button>
      </div>
    </div>
  );
}
