"use client";

import { promptDialog } from "@/lib/confirm-dialog";
import { DUES_STATUS } from "@/lib/payment-status";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Avatar, Badge, PersonLink } from "@/components/ui";
import { Alert, Spinner } from "@/components/forms";
import { IconBell, IconCheck } from "@/components/icons";
import { formatDate, money, relativeTime } from "@/lib/format";

export interface AssignmentRow {
  id: string;
  membershipId: string;
  name: string;
  avatar: string | null;
  amountDue: number;
  amountPaid: number;
  balance: number;
  status: string;
  dueDate: string | null;
  lastReminderAt: string | null;
  reminderCount: number;
}

/** One row on the dues detail/ledger page — record-payment, remind, and waive
 * are all admin-only actions, gated by the `manage` flag the page passes in. */
export function DuesAssignmentRow({
  assignment,
  setId,
  duesId,
  accountId = null,
  currency,
  manage,
}: {
  assignment: AssignmentRow;
  setId: string;
  duesId: string;
  /** The account this due is paid into; recorded payments go to it. */
  accountId?: string | null;
  currency: string;
  manage: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [amount, setAmount] = useState(String(assignment.balance || assignment.amountDue));
  const [method, setMethod] = useState("cash");

  const remind = () =>
    start(async () => {
      setError(null);
      const supabase = createClient();
      const { data, error: err } = await supabase.rpc("send_dues_reminders", {
        p_dues_id: duesId,
        p_membership_ids: [assignment.membershipId],
      });
      if (err) { setError(err.message); return; }
      if (!data) {
        setError("Not sent: this member has turned off dues notifications (or it's your own due).");
        return;
      }
      router.refresh();
    });

  const waive = async () => {
    const reason = await promptDialog({
      title: `Waive this due for ${assignment.name}?`,
      message: "They won't owe it any more and it won't count as unpaid. Only admins see the reason.",
      label: "Reason",
      placeholder: "Hardship agreed by the EXCO",
      confirmLabel: "Waive due",
    });
    if (reason === null) return;
    start(async () => {
      setError(null);
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      const { error: err } = await supabase
        .from("dues_assignments")
        .update({ status: "waived", waived_reason: reason || null, waived_by: user?.id ?? null })
        .eq("id", assignment.id);
      if (err) { setError(err.message); return; }
      router.refresh();
    });
  };

  const recordPayment = () =>
    start(async () => {
      setError(null);
      const amt = Number(amount);
      if (!amt || amt <= 0) { setError("Enter a valid amount."); return; }
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      const { error: err } = await supabase.from("payments").insert({
        set_id: setId,
        membership_id: assignment.membershipId,
        dues_id: duesId,
        assignment_id: assignment.id,
        account_id: accountId,
        amount: amt,
        currency,
        method,
        status: "confirmed",
        paid_at: new Date().toISOString(),
        note: "Recorded by an administrator",
        confirmed_by: user?.id ?? null,
        confirmed_at: new Date().toISOString(),
        created_by: user?.id ?? null,
      });
      if (err) { setError(err.message); return; }
      setRecording(false);
      router.refresh();
    });

  return (
    <li className="border-b border-[var(--color-line)] p-4 last:border-0">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <Avatar name={assignment.name} src={assignment.avatar} size={30} href={`/s/${setId}/people/${assignment.membershipId}`} />
          <div className="min-w-0">
            <PersonLink href={`/s/${setId}/people/${assignment.membershipId}`} className="block truncate text-sm font-medium">{assignment.name}</PersonLink>
            <p className="text-xs text-[var(--color-subtle)]">
              {money(assignment.amountPaid, currency)} of {money(assignment.amountDue, currency)}
              {assignment.balance < 0 ? ` · ${money(-assignment.balance, currency)} extra contribution` : ""}
              {assignment.dueDate ? ` · due ${formatDate(assignment.dueDate)}` : ""}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={(DUES_STATUS[assignment.status] ?? DUES_STATUS.pending).tone}>{(DUES_STATUS[assignment.status] ?? { label: assignment.status }).label}</Badge>
          {manage && assignment.balance > 0 && assignment.status !== "waived" ? (
            pending ? <Spinner /> : (
              <>
                <button onClick={remind} className="btn btn-quiet btn-sm" title="Send a reminder" aria-label={assignment.reminderCount ? `Send a reminder (${assignment.reminderCount} sent so far)` : "Send a reminder"}>
                  <IconBell size={13} />
                  {assignment.reminderCount > 0 ? ` ${assignment.reminderCount}` : ""}
                </button>
                <button onClick={() => setRecording((v) => !v)} className="btn btn-ghost btn-sm">
                  Record payment
                </button>
                <button onClick={waive} className="btn btn-quiet btn-sm text-[var(--color-subtle)]">
                  Waive
                </button>
              </>
            )
          ) : null}
        </div>
      </div>

      {assignment.lastReminderAt ? (
        <p className="mt-1.5 text-xs text-[var(--color-subtle)]">
          Last reminded {relativeTime(assignment.lastReminderAt)}
        </p>
      ) : null}

      {error ? <div className="mt-2"><Alert tone="error">{error}</Alert></div> : null}

      {recording ? (
        <div className="mt-3 flex flex-wrap items-end gap-2 rounded-[var(--radius-sm)] bg-[var(--color-surface-2)] p-3">
          <div>
            <label className="field-label">Amount</label>
            <input
              className="field w-32" type="number" min={0} step="0.01"
              value={amount} onChange={(e) => setAmount(e.target.value)}
            />
          </div>
          <div>
            <label className="field-label">Method</label>
            <select className="field" value={method} onChange={(e) => setMethod(e.target.value)}>
              <option value="cash">Cash</option>
              <option value="bank_transfer">Bank transfer</option>
              <option value="cheque">Cheque</option>
              <option value="other">Other</option>
            </select>
          </div>
          <button onClick={recordPayment} disabled={pending} className="btn btn-primary btn-sm">
            {pending ? <Spinner /> : <IconCheck size={14} />} Save
          </button>
        </div>
      ) : null}
    </li>
  );
}
