"use client";

import { CharCount } from "@/components/char-count";
import { confirmDialog } from "@/lib/confirm-dialog";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Alert, Spinner } from "@/components/forms";
import { IconVote } from "@/components/icons";

interface Mine {
  candidateId: string;
  positionTitle: string;
  status: string;
}

/** During the nominations stage, any active member can stand for a position. */
export function NominateSelf({
  positions,
  mine,
}: {
  positions: Array<{ id: string; title: string }>;
  mine: Mine[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [positionId, setPositionId] = useState(positions[0]?.id ?? "");
  const [manifesto, setManifesto] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const submit = () =>
    start(async () => {
      setError(null);
      if (!manifesto.trim()) {
        setError("Tell members why you're running.");
        return;
      }
      const supabase = createClient();
      const { error: err } = await supabase.rpc("nominate_candidate", {
        p_position: positionId,
        p_membership: null,
        p_manifesto: manifesto.trim(),
      });
      if (err) {
        setError(err.message);
        return;
      }
      setOpen(false);
      setManifesto("");
      router.refresh();
    });

  const withdraw = async (id: string) => {
    if (!(await confirmDialog("Withdraw this nomination?"))) return;
    start(async () => {
      const supabase = createClient();
      const { error: err } = await supabase.from("election_candidates").delete().eq("id", id);
      if (err) setError(err.message);
      router.refresh();
    });
  };

  return (
    <div className="card mt-5 p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[var(--color-brand-soft)] text-[var(--color-brand-dark)]">
            <IconVote size={19} />
          </span>
          <div>
            <p className="font-display font-semibold">Nominations are open</p>
            <p className="mt-0.5 text-sm text-[var(--color-muted)]">Put yourself forward. The electoral committee reviews every nomination.</p>
          </div>
        </div>
        {!open ? (
          <button type="button" onClick={() => setOpen(true)} className="btn btn-primary btn-sm">Stand for a position</button>
        ) : null}
      </div>

      {mine.length ? (
        <ul className="mt-4 space-y-2">
          {mine.map((m) => (
            <li key={m.candidateId} className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-sm)] bg-[var(--color-surface-2)] px-3.5 py-2.5 text-sm">
              <span>
                You&apos;re standing for <strong>{m.positionTitle}</strong> —{" "}
                <span className={m.status === "approved" ? "text-[var(--color-positive-ink)]" : m.status === "rejected" ? "text-[var(--color-critical-ink)]" : "text-[var(--color-caution-ink)]"}>
                  {m.status === "pending" ? "awaiting review" : m.status}
                </span>
              </span>
              {m.status === "pending" ? (
                <button type="button" onClick={() => withdraw(m.candidateId)} className="btn btn-quiet btn-sm">Withdraw</button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}

      {open ? (
        <div className="mt-4 space-y-3 border-t border-[var(--color-line)] pt-4">
          {error ? <Alert tone="error">{error}</Alert> : null}
          <div>
            <label className="field-label" htmlFor="nom-pos">Position</label>
            <select id="nom-pos" className="field" value={positionId} onChange={(e) => setPositionId(e.target.value)}>
              {positions.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
            </select>
          </div>
          <div>
            <label className="field-label" htmlFor="nom-man">Your manifesto</label>
            <textarea
              id="nom-man" className="field" rows={5} maxLength={2000} value={manifesto}
              onChange={(e) => setManifesto(e.target.value)}
              placeholder="What you'll do for the set if elected…"
            />
            <CharCount length={manifesto.length} max={2000} />
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={() => setOpen(false)} className="btn btn-ghost btn-sm">Cancel</button>
            <button type="button" onClick={submit} disabled={pending} className="btn btn-primary btn-sm flex-1">
              {pending ? <><Spinner /> Submitting…</> : "Submit nomination"}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
