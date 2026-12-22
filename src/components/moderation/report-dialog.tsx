"use client";

import { useDialog } from "@/lib/use-dialog";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Alert, Spinner } from "@/components/forms";
import { IconClose } from "@/components/icons";
import { Portal } from "@/components/portal";

export const REPORT_REASONS = [
  { value: "harassment", label: "Harassment or bullying" },
  { value: "hate", label: "Hate or discrimination" },
  { value: "spam", label: "Spam, scam or advertising" },
  { value: "misinformation", label: "False or misleading" },
  { value: "privacy", label: "Shares someone's private information" },
  { value: "inappropriate", label: "Inappropriate or explicit" },
  { value: "other", label: "Something else" },
];

/** Reasons for reporting a person, rather than something they posted. */
export const MEMBER_REASONS = [
  { value: "not_member", label: "I don't think they were in this set" },
  { value: "impersonation", label: "Pretending to be someone else" },
  { value: "harassment", label: "Harassment or bullying" },
  { value: "inappropriate", label: "Inappropriate behaviour" },
  { value: "spam", label: "Spam, scam or asking for money" },
  { value: "privacy", label: "Sharing someone's private information" },
  { value: "other", label: "Something else" },
];

/**
 * Lets any member flag a message, card, profile or post for the set's
 * moderators. Reports are private to the reporter and to people holding
 * `moderation.reports`.
 */
export function ReportDialog({
  setId,
  departmentId = null,
  targetType,
  targetId,
  targetLabel,
  note = null,
  onClose,
}: {
  setId: string;
  departmentId?: string | null;
  targetType: "member" | "message" | "greeting_card" | "announcement" | "business";
  targetId: string;
  targetLabel: string;
  /** Extra guidance above the reasons. */
  note?: React.ReactNode;
  onClose: () => void;
}) {
  const dialogRef = useDialog(true, onClose);
  const reasons = targetType === "member" ? MEMBER_REASONS : REPORT_REASONS;
  const [reason, setReason] = useState(reasons[0].value);
  const [details, setDetails] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);

  const submit = async () => {
    setSending(true);
    setError(null);
    const supabase = createClient();
    const { data: auth } = await supabase.auth.getUser();
    const { error: err } = await supabase.from("reports").insert({
      set_id: setId,
      department_id: departmentId,
      reporter_id: auth.user?.id,
      target_type: targetType,
      target_id: targetId,
      reason,
      details: details.trim() || null,
    });
    setSending(false);
    if (err) {
      setError(err.code === "23505" ? "You've already reported this. The moderators are looking at it." : err.message);
      return;
    }
    setDone(true);
  };

  return (
    <Portal>
<div ref={dialogRef} className="text-[var(--color-ink)] fixed inset-0 z-[80] flex items-end justify-center p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label="Report">
      <button tabIndex={-1} aria-label="Close" onClick={onClose} className="absolute inset-0 bg-[var(--color-ink)]/45 backdrop-blur-sm" />
      <div className="sheet-up relative w-full max-w-md rounded-t-[1.6rem] bg-[var(--color-surface)] p-5 shadow-2xl sm:animate-pop sm:rounded-[var(--radius-xl)]"
        style={{ paddingBottom: "calc(1.25rem + env(safe-area-inset-bottom))" }}>
        <button onClick={onClose} className="btn btn-quiet btn-icon absolute right-3 top-3" aria-label="Close">
          <IconClose size={16} />
        </button>
        {done ? (
          <div className="py-4 text-center">
            <p className="t-h3">Thanks for telling us</p>
            <p className="mt-2 text-sm text-[var(--color-muted)]">
              Your set&apos;s moderators will review it. The person you reported won&apos;t see who reported them.
            </p>
            <button onClick={onClose} className="btn btn-primary btn-sm mt-5">Done</button>
          </div>
        ) : (
          <>
            <p className="t-eyebrow">Report</p>
            <h3 className="t-h3 mt-1 pr-8">{targetLabel}</h3>
            {note ? <p className="mt-2 text-sm text-[var(--color-muted)]">{note}</p> : null}
            {error ? <div className="mt-3"><Alert tone="error">{error}</Alert></div> : null}
            <fieldset className="mt-4 space-y-1.5">
              <legend className="field-label">What&apos;s wrong?</legend>
              {reasons.map((r) => (
                <label key={r.value} className="flex cursor-pointer items-center gap-2.5 rounded-[var(--radius-sm)] px-2 py-1.5 text-sm hover:bg-[var(--color-surface-2)]">
                  <input type="radio" name="reason" value={r.value} checked={reason === r.value}
                    onChange={() => setReason(r.value)} className="h-4 w-4 accent-[var(--color-brand)]" />
                  {r.label}
                </label>
              ))}
            </fieldset>
            <div className="mt-3">
              <label className="field-label" htmlFor="report-details">Anything else moderators should know? (optional)</label>
              <textarea id="report-details" className="field" rows={3} value={details} onChange={(e) => setDetails(e.target.value)} />
            </div>
            <div className="mt-4 flex gap-2">
              <button onClick={onClose} className="btn btn-ghost btn-sm">Cancel</button>
              <button onClick={submit} disabled={sending} className="btn btn-primary btn-sm flex-1">
                {sending ? <><Spinner /> Sending…</> : "Send report"}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
</Portal>
  );
}
