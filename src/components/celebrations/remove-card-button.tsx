"use client";

import { confirmDialog } from "@/lib/confirm-dialog";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export function RemoveCardButton({ cardId, mine, onRemoved, onError }: { cardId: string; mine: boolean; onRemoved: () => void; onError: (message: string) => void }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={async () => {
        const ok = await confirmDialog({
          title: mine ? "Take this card back?" : "Remove this card?",
          message: mine ? "It will be deleted, along with any reactions to it." : "It will be deleted for everyone. You can't undo this.",
          confirmLabel: mine ? "Take it back" : "Remove card",
          cancelLabel: "Keep it",
          tone: "danger",
        });
        if (!ok) return;
        start(async () => {
          const { error } = await createClient().from("greeting_cards").delete().eq("id", cardId);
          if (error) {
            onError(mine ? "We couldn't take the card back. Try again." : "We couldn't remove the card. Try again.");
            return;
          }
          onRemoved();
          router.refresh();
        });
      }}
      className="btn btn-sm border-white/40 text-white hover:bg-white/10"
    >
      {pending ? "Removing…" : mine ? "Take it back" : "Remove"}
    </button>
  );
}
