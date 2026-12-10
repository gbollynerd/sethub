"use client";

import { useState, useTransition } from "react";
import { createClient } from "@/lib/supabase/client";
import { Alert, Spinner } from "@/components/forms";
import { REPORT_KINDS } from "./types";

/** Report or claim a set. Works for members and for people outside the set. */
export function ReportSetForm({ setId, defaultKind = "claim_ownership" }: { setId: string; defaultKind?: string }) {
  const [kind, setKind] = useState(defaultKind);
  const [details, setDetails] = useState("");
  const [contact, setContact] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();

  const submit = () =>
    start(async () => {
      setError(null);
      if (details.trim().length < 20) {
        setError("Please give a little more detail (at least 20 characters) so we can look into it.");
        return;
      }
      const { error: e } = await createClient().rpc("report_set", {
        p_set: setId, p_kind: kind, p_details: details.trim(), p_contact: contact.trim() || null,
      });
      if (e) {
        setError(e.message);
        return;
      }
      setDone(true);
    });

  if (done) {
    return (
      <Alert tone="success">
        Thanks — the SetHub team will review this. If we need more, we&apos;ll contact you{contact.trim() ? " on the details you gave" : " through your SetHub account"}.
      </Alert>
    );
  }

  return (
    <div className="space-y-4">
      {error ? <Alert tone="error">{error}</Alert> : null}
      <fieldset>
        <legend className="field-label">What&apos;s the problem?</legend>
        <div className="space-y-2">
          {REPORT_KINDS.map((k) => (
            <label key={k.value} className="flex cursor-pointer items-start gap-2.5 rounded-[var(--radius-sm)] border border-[var(--color-line)] bg-[var(--color-surface)] px-3 py-2.5 text-sm">
              <input type="radio" name="kind" value={k.value} checked={kind === k.value} onChange={() => setKind(k.value)} className="mt-0.5 accent-[var(--color-brand)]" />
              {k.label}
            </label>
          ))}
        </div>
      </fieldset>
      <div>
        <label className="field-label" htmlFor="report-details">Details</label>
        <textarea
          id="report-details" className="field" rows={5} maxLength={2000} value={details}
          onChange={(e) => setDetails(e.target.value)}
          placeholder={kind === "claim_ownership"
            ? "Who you are, your role in the class (e.g. elected class president 2010–2012), and who can confirm it — your alumni association, school office or EXCO members."
            : "Tell us what's wrong and how you know."}
        />
        <p className="mt-1 text-right text-xs text-[var(--color-subtle)]">{details.length}/2000</p>
      </div>
      <div>
        <label className="field-label" htmlFor="report-contact">How can we reach you? <span className="font-normal text-[var(--color-subtle)]">(optional)</span></label>
        <input id="report-contact" className="field" maxLength={200} value={contact} onChange={(e) => setContact(e.target.value)} placeholder="Phone or email" />
      </div>
      <button type="button" onClick={submit} disabled={pending} className="btn btn-primary">
        {pending ? <><Spinner /> Sending…</> : "Send to SetHub"}
      </button>
    </div>
  );
}
