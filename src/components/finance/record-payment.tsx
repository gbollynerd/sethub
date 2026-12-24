"use client";

import { LIMITS } from "@/lib/text-limits";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Alert, Spinner } from "@/components/forms";
import { IconCheck, IconUpload } from "@/components/icons";
import { money } from "@/lib/format";

interface Assignment {
  id: string;
  duesId: string;
  label: string;
  balance: number;
  /** The account this due is paid into. */
  accountId?: string | null;
  accountLabel?: string | null;
}

/**
 * Members record their own payment; it lands as `submitted` and only becomes
 * ledger money once an officer with `finance.payments_confirm` approves it.
 */
export function RecordPayment({
  setId,
  membershipId,
  currency,
  assignments,
  extraAccountId = null,
}: {
  setId: string;
  membershipId: string;
  currency: string;
  assignments: Assignment[];
  /** Where contributions that aren't for a due are paid. */
  extraAccountId?: string | null;
}) {
  const router = useRouter();
  const [assignmentId, setAssignmentId] = useState(assignments[0]?.id ?? "");
  const [amount, setAmount] = useState(String(assignments[0]?.balance ?? ""));
  const [method, setMethod] = useState("bank_transfer");
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [receipt, setReceipt] = useState<File | null>(null);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const selected = assignments.find((a) => a.id === assignmentId);
  // Anything above the due, or not for a due at all, is a voluntary contribution.
  const extra = selected ? Math.max(0, Math.round((Number(amount) - selected.balance) * 100) / 100) : 0;

  const submit = () =>
    start(async () => {
      setError(null);
      if (!amount || Number(amount) <= 0) {
        setError("Enter the amount you transferred.");
        return;
      }

      const supabase = createClient();

      // Optional receipt: stored privately under the set, readable only by the
      // payer and people who can view finances.
      let proofPath: string | null = null;
      if (receipt) {
        const ext = (receipt.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
        const path = `${setId}/payments/${membershipId}/${crypto.randomUUID()}.${ext}`;
        const { error: upErr } = await supabase.storage
          .from("receipts")
          .upload(path, receipt, { contentType: receipt.type || undefined, upsert: false });
        if (upErr) {
          setError("The receipt didn't upload. Try again, or send without it.");
          return;
        }
        proofPath = path;
      }

      const { error: err } = await supabase.from("payments").insert({
        set_id: setId,
        membership_id: membershipId,
        assignment_id: assignmentId || null,
        dues_id: selected?.duesId || null,
        account_id: selected?.accountId || extraAccountId,
        amount: Number(amount),
        currency,
        method,
        status: "submitted",
        reference: reference.trim() || null,
        note: note.trim() || (selected ? null : "Extra contribution"),
        proof_path: proofPath,
        paid_at: new Date().toISOString(),
      });

      if (err) {
        setError(/row-level|permission/i.test(err.message) ? "You can't record payments in this set. Ask the treasurer." : "That didn't save. Please try again.");
        return;
      }
      setDone(true);
      setReceipt(null);
      router.refresh();
    });

  if (done) {
    return (
      <div className="rounded-[var(--radius-md)] bg-[var(--color-positive-soft)] p-4 text-center">
        <span className="mx-auto grid h-11 w-11 place-items-center rounded-full bg-[var(--color-positive-fill)] text-white">
          <IconCheck size={20} />
        </span>
        <p className="mt-3 font-display text-sm font-semibold">Recorded — awaiting confirmation</p>
        <p className="mt-1 text-sm leading-relaxed text-[var(--color-ink-2)]">
          The treasurer or financial secretary will check your transfer against the bank statement. Until they
          confirm it, it shows as &ldquo;Awaiting confirmation&rdquo; and your balance doesn&apos;t change. Once
          confirmed, your balance goes down and the payment is added to the set ledger. If they reject it, you&apos;ll
          be notified with the reason.
        </p>
        <button onClick={() => setDone(false)} className="btn btn-ghost btn-sm mt-3">
          Record another
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-3.5">
      {error ? <Alert tone="error">{error}</Alert> : null}

      <Alert tone="info">
        Pay first, then record it. Recording doesn&apos;t move money or mark the due as paid: it goes to the
        treasurer to confirm against the bank statement.
      </Alert>

      <div>
        <label className="field-label" htmlFor="pay-for">What are you paying?</label>
        <select
          id="pay-for" className="field" value={assignmentId}
          onChange={(e) => {
            setAssignmentId(e.target.value);
            const a = assignments.find((x) => x.id === e.target.value);
            setAmount(a ? String(a.balance) : "");
          }}
        >
          {assignments.map((a) => (
            <option key={a.id} value={a.id}>
              {a.label} — {money(a.balance, currency)} outstanding
            </option>
          ))}
          <option value="">An extra contribution (not for a due)</option>
        </select>
        {selected?.accountLabel ? (
          <p className="mt-1.5 text-xs text-[var(--color-muted)]">
            Should have been sent to <strong className="text-[var(--color-ink-2)]">{selected.accountLabel}</strong>
          </p>
        ) : null}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="field-label" htmlFor="pay-amount">Amount ({currency})</label>
          <input
            id="pay-amount" type="number" min={0.01} step="0.01" className="field"
            value={amount} onChange={(e) => setAmount(e.target.value)}
          />
        </div>
        <div>
          <label className="field-label" htmlFor="pay-method">Method</label>
          <select id="pay-method" className="field" value={method} onChange={(e) => setMethod(e.target.value)}>
            <option value="bank_transfer">Bank transfer</option>
            <option value="cash">Cash</option>
            <option value="ussd">USSD</option>
            <option value="card">Card</option>
            <option value="paystack">Paystack</option>
            <option value="flutterwave">Flutterwave</option>
            <option value="cheque">Cheque</option>
            <option value="other">Other</option>
          </select>
        </div>
      </div>

      {extra > 0 ? (
        <p role="status" className="rounded-[var(--radius-sm)] bg-[var(--color-positive-soft)] px-3.5 py-2.5 text-sm text-[var(--color-ink-2)]">
          That&apos;s {money(extra, currency)} more than you owe. The extra is recorded as a voluntary contribution to the set. Thank you.
        </p>
      ) : null}

      <div>
        <label className="field-label" htmlFor="pay-ref">Transfer reference</label>
        <input
          id="pay-ref" className="field" maxLength={LIMITS.line} value={reference}
          onChange={(e) => setReference(e.target.value)}
          placeholder="The narration on your bank app"
        />
      </div>

      <div>
        <label className="field-label" htmlFor="pay-note">Note (optional)</label>
        <input
          id="pay-note" className="field" maxLength={LIMITS.short} value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Paid two months together"
        />
      </div>

      <div>
        <label className="field-label" htmlFor="pay-receipt">Receipt (optional)</label>
        <input
          id="pay-receipt" type="file" accept="image/*,application/pdf" className="field file:mr-3 file:rounded-full file:border-0 file:bg-[var(--color-brand-soft)] file:px-3 file:py-1 file:text-xs file:font-semibold file:text-[var(--color-brand-deep)]"
          onChange={(e) => {
            const f = e.target.files?.[0] ?? null;
            if (f && f.size > 10 * 1024 * 1024) {
              setError("That file is over 10 MB. Try a screenshot instead.");
              e.target.value = "";
              setReceipt(null);
              return;
            }
            setError(null);
            setReceipt(f);
          }}
        />
        <p className="mt-1.5 text-xs text-[var(--color-muted)]">
          A screenshot or PDF of the transfer helps the treasurer confirm it faster. Only you and the finance officers can see it.
        </p>
      </div>

      <button onClick={submit} disabled={pending} className="btn btn-primary w-full">
        {pending ? <><Spinner /> Sending for confirmation…</> : <><IconUpload size={16} /> Send for confirmation</>}
      </button>

      <p className="text-center text-xs text-[var(--color-subtle)]">
        Your balance updates only after the treasurer confirms the payment.
      </p>
    </div>
  );
}
