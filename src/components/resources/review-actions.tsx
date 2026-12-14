"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { confirmDialog, promptDialog } from "@/lib/confirm-dialog";
import { IconCheck } from "@/components/icons";

type Table = "documents" | "album_media" | "useful_links";

/** Approve or turn down something a member added. The member is notified either way. */
export function ReviewActions({ table, id, label }: { table: Table; id: string; label: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const decide = (status: "approved" | "rejected", note: string | null) =>
    start(async () => {
      setError(null);
      const { data, error: e } = await createClient()
        .from(table)
        .update({ status, review_note: note })
        .eq("id", id)
        .select("status")
        .maybeSingle();
      if (e || !data) return setError(e?.message ?? "You can't review this item.");
      setDone(status === "approved" ? "Approved" : "Not approved");
      router.refresh();
    });

  if (done) return <span className="text-sm font-semibold text-[var(--color-muted)]">{done}</span>;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" disabled={pending} className="btn btn-primary btn-sm" onClick={() => decide("approved", null)}>
        <IconCheck size={14} /> Approve
      </button>
      <button
        type="button"
        disabled={pending}
        className="btn btn-ghost btn-sm"
        onClick={async () => {
          const note = await promptDialog({
            title: `Don't share ${label}?`,
            message: "It stays hidden from the set. The member who added it sees your reason and can remove it.",
            label: "Reason (optional)",
            placeholder: "It's a duplicate of the one already shared",
            confirmLabel: "Don't approve",
            tone: "default",
          });
          if (note === null) return;
          decide("rejected", note.trim() || null);
        }}
      >
        Don&apos;t approve
      </button>
      {error ? <span className="text-xs text-[var(--color-critical-ink)]" role="alert">{error}</span> : null}
    </div>
  );
}

/** Lets the person who added an item (or an approver) remove it, file included. */
export function RemoveOwnItem({ table, id, bucket, path, label }: { table: Table; id: string; bucket?: "documents" | "albums"; path?: string; label: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-col items-end">
      <button
        type="button"
        disabled={pending}
        className="btn btn-quiet btn-sm whitespace-nowrap text-[var(--color-critical-ink)]"
        onClick={async () => {
          if (!(await confirmDialog({ title: `Delete ${label}?`, message: "This can't be undone.", confirmLabel: "Delete", tone: "danger" }))) return;
          start(async () => {
            const supabase = createClient();
            const { data, error: e } = await supabase.from(table).delete().eq("id", id).select("id");
            if (e || !data?.length) return setError(e?.message ?? "You can only delete what you added.");
            if (bucket && path) await supabase.storage.from(bucket).remove([path]);
            router.refresh();
          });
        }}
      >
        {pending ? "Deleting…" : "Delete"}
      </button>
      {error ? <span className="text-xs text-[var(--color-critical-ink)]" role="alert">{error}</span> : null}
    </span>
  );
}
