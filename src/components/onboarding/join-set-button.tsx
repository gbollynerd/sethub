"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Spinner } from "@/components/forms";
import { EMPTY_CHOICES, JoinDetails, choicesProblem, type JoinOptions } from "@/components/onboarding/join-details";

/** Joins (or asks to join) a set, then opens the link the person came from. */
export function JoinSetButton({
  setId,
  open,
  next,
  options = null,
}: {
  setId: string;
  open: boolean;
  next: string;
  /** Department, house and hostel lists to pick from. */
  options?: JoinOptions | null;
}) {
  const router = useRouter();
  const [choices, setChoices] = useState(EMPTY_CHOICES);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const join = () =>
    start(async () => {
      setError(null);
      const problem = choicesProblem(options, choices);
      if (problem) {
        setError(problem);
        return;
      }
      const supabase = createClient();
      const { error: joinErr } = await supabase.rpc("join_set", {
        p_set_id: setId,
        p_department_id: choices.department_id || null,
        p_profile: { house_id: choices.house_id || null, hostel_id: choices.hostel_id || null },
      });
      if (joinErr) {
        setError(joinErr.message || "We couldn't add you to this set. Try again.");
        return;
      }
      router.push(open ? next : `/app/pending/${setId}`);
      router.refresh();
    });

  return (
    <div className="mx-auto mt-8 max-w-sm">
      <div className="mb-4 grid gap-4 text-left">
        <JoinDetails options={options} value={choices} onChange={setChoices} idPrefix="join" />
      </div>
      <button type="button" onClick={join} disabled={pending} className="btn btn-primary">
        {pending ? <Spinner /> : null} {open ? "Join and open the link" : "Ask to join"}
      </button>
      {error ? <p className="mt-3 text-sm text-[var(--color-critical-ink)]">{error}</p> : null}
    </div>
  );
}
