"use client";

import { confirmDialog } from "@/lib/confirm-dialog";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Spinner } from "@/components/forms";
import { IconBell } from "@/components/icons";

/**
 * One press reminds every member who still owes anything in the set. Each
 * person gets a single notification (and push) listing only the dues and
 * levies they personally still owe, so nobody is chased for something
 * they've paid. Anyone reminded in the last 24 hours is skipped.
 */
export function SendAllDuesRemindersButton({ setId, owingCount }: { setId: string; owingCount?: number }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [result, setResult] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  const send = async () => {
    const who = owingCount
      ? `the ${owingCount} member${owingCount === 1 ? "" : "s"} who still owe`
      : "every member who still owes";
    const ok = await confirmDialog(
      `Send a reminder to ${who}? Each person is told only about the dues and levies they owe. Anyone reminded in the last 24 hours is skipped.`,
    );
    if (!ok) return;
    start(async () => {
      setResult(null);
      const { data, error } = await createClient().rpc("send_all_dues_reminders", { p_set_id: setId });
      if (error) return setResult({ tone: "error", text: error.message });
      const n = (data as number) ?? 0;
      setResult(
        n > 0
          ? { tone: "ok", text: `Reminded ${n} member${n === 1 ? "" : "s"}.` }
          : { tone: "ok", text: "No one to remind: everyone is paid up, was reminded in the last 24 hours, or has dues notifications off." },
      );
      router.refresh();
    });
  };

  return (
    <div className="flex flex-col items-start gap-1.5">
      <button type="button" onClick={send} disabled={pending} className="btn btn-soft btn-sm">
        {pending ? <Spinner /> : <IconBell size={15} />} Remind everyone owing
      </button>
      {result ? (
        <p role="status" className={`max-w-xs text-xs ${result.tone === "error" ? "text-[var(--color-critical-ink)]" : "text-[var(--color-muted)]"}`}>
          {result.text}
        </p>
      ) : null}
    </div>
  );
}
