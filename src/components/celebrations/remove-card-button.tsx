"use client";

import { confirmDialog } from "@/lib/confirm-dialog";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { IconClose } from "@/components/icons";

export function RemoveCardButton({ cardId, mine }: { cardId: string; mine: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={async () => {
        if (!(await confirmDialog(mine ? "Take this card back?" : "Remove this card from the wall?"))) return;
        start(async () => {
          await createClient().from("greeting_cards").delete().eq("id", cardId);
          router.refresh();
        });
      }}
      className="absolute right-2 top-2 z-10 grid h-7 w-7 place-items-center rounded-full bg-black/25 text-white opacity-80 transition hover:opacity-100"
      aria-label="Remove card"
    >
      <IconClose size={13} />
    </button>
  );
}
