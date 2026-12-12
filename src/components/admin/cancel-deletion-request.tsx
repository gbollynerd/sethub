"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { confirmDialog } from "@/lib/confirm-dialog";

export function CancelDeletionRequest({ setId }: { setId: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div>
      <button
        type="button"
        disabled={pending}
        className="btn btn-ghost btn-sm"
        onClick={async () => {
          if (!(await confirmDialog({ title: "Withdraw the deletion request?", message: "The set stays as it is.", confirmLabel: "Withdraw request", tone: "default" }))) return;
          start(async () => {
            setError(null);
            const { error: e } = await createClient().rpc("cancel_set_deletion_request", { p_set: setId });
            if (e) return setError(e.message);
            router.refresh();
          });
        }}
      >
        {pending ? "Withdrawing…" : "Withdraw request"}
      </button>
      {error ? <p className="mt-2 text-xs text-[var(--color-critical-ink)]" role="alert">{error}</p> : null}
    </div>
  );
}
