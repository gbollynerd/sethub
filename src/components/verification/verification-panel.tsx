"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Alert, Spinner } from "@/components/forms";
import { IconCheck, IconShield } from "@/components/icons";
import type { VerificationState } from "./types";

/** Owner: request (or update) verification. */
export function RequestVerificationForm({ setId, state }: { setId: string; state: VerificationState }) {
  const router = useRouter();
  const [role, setRole] = useState(state.request?.status === "pending" ? state.request.role_in_set : "");
  const [evidence, setEvidence] = useState(state.request?.status === "pending" ? state.request.evidence : "");
  const [phone, setPhone] = useState(state.request?.status === "pending" ? state.request.contact_phone ?? "" : "");
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [pending, start] = useTransition();

  const submit = () =>
    start(async () => {
      setError(null);
      if (role.trim().length < 2) return setError("Tell us your role in the class.");
      if (evidence.trim().length < 20) return setError("Tell us how we can confirm you represent this class (at least 20 characters).");
      const digits = phone.replace(/[^\d+]/g, "");
      if (digits && !/^\+?\d{7,15}$/.test(digits)) return setError("Enter the phone number with its country code, e.g. +234 803 000 0000.");
      const { error: e } = await createClient().rpc("request_set_verification", {
        p_set: setId, p_role: role.trim(), p_evidence: evidence.trim(), p_phone: digits || null,
      });
      if (e) return setError(e.message);
      setSent(true);
      router.refresh();
    });

  return (
    <div className="space-y-4">
      {error ? <Alert tone="error">{error}</Alert> : null}
      {sent ? <Alert tone="success">Sent. We&apos;ll review it and notify you here.</Alert> : null}
      <div>
        <label className="field-label" htmlFor="v-role">Your role in this class</label>
        <input id="v-role" className="field" maxLength={120} value={role} onChange={(e) => setRole(e.target.value)} placeholder="e.g. Class president 2008–2012, or current alumni chapter secretary" />
      </div>
      <div>
        <label className="field-label" htmlFor="v-evidence">How can we confirm it?</label>
        <textarea
          id="v-evidence" className="field" rows={5} maxLength={2000} value={evidence} onChange={(e) => setEvidence(e.target.value)}
          placeholder="Who can vouch for you outside SetHub — the alumni association, the school's alumni office, or your EXCO — with how to reach them. Links to the class WhatsApp group or an alumni page help too."
        />
        <p className="mt-1 text-right text-xs text-[var(--color-subtle)]">{evidence.length}/2000</p>
      </div>
      <div>
        <label className="field-label" htmlFor="v-phone">Phone we can call you on <span className="font-normal text-[var(--color-subtle)]">(optional, only SetHub sees it)</span></label>
        <input id="v-phone" className="field" type="tel" maxLength={22} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+234 803 000 0000" />
      </div>
      <button type="button" onClick={submit} disabled={pending} className="btn btn-primary">
        {pending ? <><Spinner /> Sending…</> : state.request?.status === "pending" ? "Update my request" : "Request verification"}
      </button>
    </div>
  );
}

/** Member: vouch for the organiser (or withdraw). */
export function VouchControl({ setId, state }: { setId: string; state: VerificationState }) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const act = (vouch: boolean) =>
    start(async () => {
      setError(null);
      const supabase = createClient();
      const { error: e } = vouch
        ? await supabase.rpc("vouch_for_set", { p_set: setId, p_note: note.trim() || null })
        : await supabase.rpc("withdraw_vouch", { p_set: setId });
      if (e) return setError(e.message);
      router.refresh();
    });

  if (state.i_vouched) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <span className="flex items-center gap-1.5 text-sm font-medium text-[var(--color-positive-ink)]"><IconCheck size={16} /> You&apos;ve vouched for this set</span>
        <button type="button" onClick={() => act(false)} disabled={pending} className="btn btn-quiet btn-sm">Withdraw</button>
        {error ? <p className="w-full text-xs text-[var(--color-critical-ink)]">{error}</p> : null}
      </div>
    );
  }
  return (
    <div className="space-y-3">
      <p className="text-sm text-[var(--color-muted)]">
        Were you in this class, and do you recognise <strong className="text-[var(--color-ink)]">{state.owner_name ?? "the organiser"}</strong> as someone entitled to run it? Your vouch is optional, but it helps SetHub verify the set.
      </p>
      <input className="field" maxLength={280} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional — e.g. “She was our class captain in SS3”" />
      <button type="button" onClick={() => act(true)} disabled={pending} className="btn btn-soft btn-sm">
        {pending ? <Spinner /> : <IconShield size={15} />} I vouch for this set
      </button>
      {error ? <p className="text-xs text-[var(--color-critical-ink)]">{error}</p> : null}
    </div>
  );
}
