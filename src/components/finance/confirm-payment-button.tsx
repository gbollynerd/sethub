"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Spinner } from "@/components/forms";
import { IconCheck } from "@/components/icons";

/**
 * Confirms a recorded payment: the member's balance goes down, it joins the
 * set ledger, and the member is notified.
 */
export function ConfirmPaymentButton({ paymentId }: { paymentId: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const confirm = () =>
    start(async () => {
      setError(null);
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      const { error: e } = await supabase
        .from("payments")
        .update({ status: "confirmed", confirmed_at: new Date().toISOString(), confirmed_by: user?.id ?? null, rejected_reason: null })
        .eq("id", paymentId)
        .select("id")
        .single();
      if (e) return setError("Couldn't confirm it. You may not have permission, or it changed. Refresh and try again.");
      router.refresh();
    });

  return (
    <span className="inline-flex flex-col items-end gap-1">
      <button type="button" onClick={confirm} disabled={pending} className="btn btn-soft btn-sm whitespace-nowrap">
        {pending ? <Spinner /> : <IconCheck size={14} />} Confirm
      </button>
      {error ? <span role="alert" className="max-w-[16rem] text-right text-xs text-[var(--color-critical-ink)]">{error}</span> : null}
    </span>
  );
}
