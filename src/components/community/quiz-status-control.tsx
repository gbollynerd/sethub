"use client";

import { confirmDialog } from "@/lib/confirm-dialog";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Spinner } from "@/components/forms";

/** Open / close / reopen a quiz. Opening sends the "quiz is open" notification. */
export function QuizStatusControl({ quizId, status, questionCount }: { quizId: string; status: string; questionCount: number }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const set = async (next: string, confirmText: string) => {
    if (!(await confirmDialog(confirmText))) return;
    start(async () => {
      setError(null);
      const supabase = createClient();
      const patch: Record<string, unknown> = { status: next };
      if (next === "open") patch.opens_at = new Date().toISOString();
      if (next === "closed") patch.closes_at = new Date().toISOString();
      if (next === "open") patch.closes_at = null;
      const { error: err } = await supabase.from("quizzes").update(patch).eq("id", quizId);
      if (err) setError(err.message);
      router.refresh();
    });
  };

  return (
    <div className="mt-4 flex flex-wrap items-center gap-2">
      {status === "draft" || status === "scheduled" ? (
        <button
          type="button"
          disabled={pending || questionCount === 0}
          onClick={() => set("open", "Open this quiz now? Every member will be notified and can start playing.")}
          className="btn btn-primary btn-sm"
          title={questionCount === 0 ? "Add questions first" : undefined}
        >
          {pending ? <Spinner /> : null} Open quiz now
        </button>
      ) : null}
      {status === "open" ? (
        <button type="button" disabled={pending} onClick={() => set("closed", "Close this quiz? No more attempts will be accepted, and answers become visible if you allowed it.")} className="btn btn-ghost btn-sm">
          {pending ? <Spinner /> : null} Close quiz
        </button>
      ) : null}
      {status === "closed" ? (
        <button type="button" disabled={pending} onClick={() => set("open", "Reopen this quiz?")} className="btn btn-ghost btn-sm">
          Reopen
        </button>
      ) : null}
      {questionCount === 0 ? <span className="text-xs text-[var(--color-subtle)]">Add questions before opening.</span> : null}
      {error ? <span className="text-xs text-[var(--color-critical-ink)]">{error}</span> : null}
    </div>
  );
}
