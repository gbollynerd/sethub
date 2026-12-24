"use client";

import { confirmDialog } from "@/lib/confirm-dialog";
import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Alert, Spinner } from "@/components/forms";
import { IconCheck } from "@/components/icons";

export const STAGES = [
  { key: "draft", label: "Draft", hint: "Set up positions and the timetable. Only managers can see it." },
  { key: "nominations", label: "Nominations", hint: "Members can put themselves forward. You approve or reject each one." },
  { key: "campaign", label: "Campaign", hint: "Candidate list is final and public. No new nominations." },
  { key: "voting", label: "Voting", hint: "Every active member can cast one secret ballot." },
  { key: "counting", label: "Counting", hint: "Voting is closed. Results stay sealed until you publish." },
  { key: "published", label: "Results", hint: "Results are visible to everyone. This can't be undone." },
] as const;

type Stage = (typeof STAGES)[number]["key"] | "cancelled";

const NEXT_LABEL: Record<string, string> = {
  draft: "Open nominations",
  nominations: "Close nominations",
  campaign: "Open voting",
  voting: "Close voting",
  counting: "Publish results",
};

/** Stage stepper + "move to next stage" for election managers. */
export function ElectionControls({
  setId,
  electionId,
  stage,
  approvedCount,
  pendingCount,
  canPublish,
}: {
  setId: string;
  electionId: string;
  stage: Stage;
  approvedCount: number;
  pendingCount: number;
  canPublish: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const idx = STAGES.findIndex((s) => s.key === stage);
  const next = idx >= 0 && idx < STAGES.length - 1 ? STAGES[idx + 1] : null;

  const move = async (to: Stage, confirmText: string) => {
    if (!(await confirmDialog(confirmText))) return;
    start(async () => {
      setError(null);
      const supabase = createClient();
      const { error: err } = await supabase.rpc("set_election_stage", { p_election: electionId, p_stage: to });
      if (err) {
        setError(err.message);
        return;
      }
      router.refresh();
    });
  };

  const confirmFor = (to: string) =>
    to === "voting"
      ? `Open voting now? ${approvedCount} approved candidate${approvedCount === 1 ? "" : "s"} will be on the ballot${pendingCount ? `, and ${pendingCount} pending nomination${pendingCount === 1 ? "" : "s"} will be left off` : ""}. Candidates are locked once voting starts.`
      : to === "published"
        ? "Publish results to every member? This can't be undone."
        : to === "counting"
          ? "Close voting now? No more ballots will be accepted."
          : `Move the election to “${STAGES.find((s) => s.key === to)?.label}”?`;

  return (
    <div className="card mt-5 p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="t-eyebrow">Election controls</p>
          <p className="mt-1 text-sm text-[var(--color-muted)]">
            {stage === "cancelled" ? "This election was cancelled." : STAGES[idx]?.hint}
          </p>
        </div>
        <Link href={`/s/${setId}/elections/${electionId}/candidates`} className="btn btn-ghost btn-sm">
          Candidates{pendingCount ? ` · ${pendingCount} to review` : ""}
        </Link>
      </div>

      {error ? <div className="mt-3"><Alert tone="error">{error}</Alert></div> : null}

      <ol tabIndex={0} aria-label="Election stages" className="no-scrollbar mt-5 flex gap-1.5 overflow-x-auto pb-1">
        {STAGES.map((s, i) => {
          const done = idx > i;
          const on = idx === i;
          return (
            <li key={s.key} className="flex shrink-0 items-center gap-1.5">
              <span
                className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ${
                  on
                    ? "bg-[var(--color-inverse)] text-[var(--color-on-inverse)]"
                    : done
                      ? "bg-[var(--color-brand-soft)] text-[var(--color-brand-deep)]"
                      : "bg-[var(--color-surface-2)] text-[var(--color-subtle)]"
                }`}
              >
                {done ? <IconCheck size={12} /> : <span className="tabular">{i + 1}</span>}
                {s.label}
              </span>
              {i < STAGES.length - 1 ? <span className="h-px w-3 bg-[var(--color-line-strong)]" aria-hidden="true" /> : null}
            </li>
          );
        })}
      </ol>

      {stage !== "cancelled" && stage !== "published" ? (
        <div className="mt-5 flex flex-wrap gap-2">
          {next && (next.key !== "published" || canPublish) ? (
            <button type="button" disabled={pending} onClick={() => move(next.key, confirmFor(next.key))} className="btn btn-primary btn-sm">
              {pending ? <Spinner /> : null} {NEXT_LABEL[stage] ?? `Move to ${next.label}`}
            </button>
          ) : null}
          {stage === "nominations" ? (
            <button type="button" disabled={pending} onClick={() => move("voting", confirmFor("voting"))} className="btn btn-ghost btn-sm">
              Skip campaign, open voting
            </button>
          ) : null}
          {idx > 0 && idx < 3 ? (
            <button type="button" disabled={pending} onClick={() => move(STAGES[idx - 1].key, `Go back to “${STAGES[idx - 1].label}”?`)} className="btn btn-quiet btn-sm">
              Back a stage
            </button>
          ) : null}
          <button
            type="button"
            disabled={pending}
            onClick={() => move("cancelled", "Cancel this election? It will be closed for everyone and can't be reopened.")}
            className="btn btn-quiet btn-sm text-[var(--color-critical-ink)]"
          >
            Cancel election
          </button>
        </div>
      ) : null}
    </div>
  );
}
