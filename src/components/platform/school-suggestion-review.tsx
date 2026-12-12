"use client";

import { confirmDialog } from "@/lib/confirm-dialog";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Alert, Spinner } from "@/components/forms";
import { Badge } from "@/components/ui";
import type { SchoolLite } from "@/lib/school-match";

export type SimilarSchool = SchoolLite;

const TYPES = [
  ["secondary_school", "Secondary school"],
  ["university", "University"],
  ["polytechnic", "Polytechnic"],
  ["college_of_education", "College of education"],
  ["technical_school", "Technical school"],
  ["vocational", "Vocational institution"],
  ["primary_school", "Primary school"],
  ["seminary", "Seminary"],
  ["other", "Other"],
] as const;
const typeLabel = (t: string) => TYPES.find(([v]) => v === t)?.[1] ?? t;

/**
 * One school suggestion: correct the details, then approve it into the
 * directory, link it to a school that's already listed, or reject it with a
 * reason. The member is notified either way.
 */
export function SchoolSuggestionReview({
  suggestion: s,
  similar,
  compact = false,
}: {
  compact?: boolean;
  suggestion: {
    id: string;
    name: string;
    type: string;
    city: string;
    state: string;
    country: string | null;
    website: string | null;
    foundedYear: number | null;
    notes: string | null;
    submittedBy: string;
    submittedOn: string;
  };
  similar: SimilarSchool[];
}) {
  const router = useRouter();
  const [name, setName] = useState(s.name);
  const [type, setType] = useState(s.type);
  const [city, setCity] = useState(s.city);
  const [state, setState] = useState(s.state);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const id = (f: string) => `sug-${s.id}-${f}`;

  const review = (action: "approve" | "reject" | "link", extra: Record<string, unknown>, ok: string) =>
    start(async () => {
      setError(null);
      const { error: e } = await createClient().rpc("review_school_recommendation", {
        p_id: s.id,
        p_action: action,
        p_note: note.trim() || null,
        ...extra,
      });
      if (e) return setError(e.message);
      setDone(ok);
      router.refresh();
    });

  const approve = async () => {
    if (!name.trim()) return setError("The school needs a name.");
    if (!(await confirmDialog(`Add “${name.trim()}” to the directory? Members can find it and start sets straight away.`))) return;
    review("approve", { p_name: name.trim(), p_type: type, p_city: city, p_state: state }, `${name.trim()} is now in the directory. The member has been told.`);
  };
  const reject = async () => {
    if (note.trim().length < 5) return setError("Add a short reason for the member before rejecting (at least 5 characters).");
    if (!(await confirmDialog(`Reject the suggestion for “${s.name}”? The member sees your note.`))) return;
    review("reject", {}, "Suggestion rejected. The member has been told why.");
  };
  const link = async (school: SimilarSchool) => {
    if (!(await confirmDialog(`Mark this as “${school.name}”, which is already listed? Nothing new is added.`))) return;
    review("link", { p_institution: school.id }, `Linked to ${school.name}. The member has been pointed to it.`);
  };

  if (done) return <Alert tone="success">{done}</Alert>;

  return (
    <div className="space-y-4">
      {compact ? null : <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-display font-semibold">{s.name}</p>
          <p className="text-sm text-[var(--color-muted)]">
            {typeLabel(s.type)}
            {[s.city, s.state, s.country].filter(Boolean).length ? ` · ${[s.city, s.state, s.country].filter(Boolean).join(", ")}` : ""}
            {s.foundedYear ? ` · founded ${s.foundedYear}` : ""}
          </p>
          <p className="text-sm text-[var(--color-muted)]">Suggested by {s.submittedBy} · {s.submittedOn}</p>
        </div>
        <Badge tone="caution">Waiting</Badge>
      </div>}

      {s.notes || s.website ? (
        <dl className="grid gap-2 rounded-[var(--radius-md)] bg-[var(--color-surface-2)] p-3 text-sm sm:grid-cols-[6rem_1fr]">
          {s.website ? (
            <>
              <dt className="text-[var(--color-muted)]">Website</dt>
              <dd className="min-w-0 break-words">
                <a href={s.website} target="_blank" rel="noopener noreferrer" className="font-medium text-[var(--color-brand-deep)] underline-offset-2 hover:underline">
                  {s.website}
                </a>
              </dd>
            </>
          ) : null}
          {s.notes ? (
            <>
              <dt className="text-[var(--color-muted)]">Notes</dt>
              <dd className="whitespace-pre-wrap">{s.notes}</dd>
            </>
          ) : null}
        </dl>
      ) : null}

      <div className="rounded-[var(--radius-md)] border border-[var(--color-line)] p-3.5">
        <p className="text-sm font-semibold">Already in the directory?</p>
        {similar.length ? (
          <ul className="mt-2 space-y-2">
            {similar.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span className="min-w-0">
                  <span className="font-medium">{m.name}</span>
                  <span className="text-[var(--color-muted)]">
                    {" "}· {typeLabel(m.type)}{m.city || m.state ? ` · ${[m.city, m.state].filter(Boolean).join(", ")}` : ""}
                  </span>
                </span>
                <button type="button" className="btn btn-ghost btn-sm" disabled={pending} onClick={() => link(m)}>
                  It&apos;s this one
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1 text-sm text-[var(--color-muted)]">No similar school found. It looks new.</p>
        )}
      </div>

      <fieldset className="space-y-3">
        <legend className="text-sm font-semibold">Details to add (correct anything first)</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="field-label" htmlFor={id("name")}>School name</label>
            <input id={id("name")} className="field" value={name} maxLength={200} onChange={(e) => setName(e.target.value)} />
          </div>
          <div>
            <label className="field-label" htmlFor={id("type")}>Type</label>
            <select id={id("type")} className="field" value={type} onChange={(e) => setType(e.target.value)}>
              {TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </div>
          <div>
            <label className="field-label" htmlFor={id("city")}>City / town</label>
            <input id={id("city")} className="field" value={city} maxLength={120} onChange={(e) => setCity(e.target.value)} />
          </div>
          <div>
            <label className="field-label" htmlFor={id("state")}>State</label>
            <input id={id("state")} className="field" value={state} maxLength={120} onChange={(e) => setState(e.target.value)} />
          </div>
        </div>
        <div>
          <label className="field-label" htmlFor={id("note")}>Note to the member</label>
          <input
            id={id("note")} className="field" value={note} maxLength={500}
            onChange={(e) => setNote(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }}
            placeholder="Optional when approving; required when rejecting"
          />
        </div>
      </fieldset>

      {error ? <Alert tone="error">{error}</Alert> : null}

      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-primary btn-sm" disabled={pending} onClick={approve}>
          {pending ? <Spinner /> : null} Approve and add to directory
        </button>
        <button type="button" className="btn btn-danger btn-sm" disabled={pending} onClick={reject}>
          Reject
        </button>
      </div>
    </div>
  );
}
