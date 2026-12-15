"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

export interface CardReaction {
  emoji: string;
  count: number;
  mine: boolean;
}

const QUICK = ["❤️", "😂", "🙏", "🎉", "😍", "👍"];

/**
 * Emoji reactions under a greeting card. Tap an emoji to add yours, tap it
 * again to take it back. The card's sender is told who reacted (by the
 * database, with a link back to the card).
 */
export function CardReactions({
  cardId,
  setId,
  membershipId,
  initial,
}: {
  cardId: string;
  setId: string;
  /** The viewer's membership in this set; reacting needs one. Null for the
   *  card's sender, who sees the reactions but can't add any. */
  membershipId: string | null;
  initial: CardReaction[];
}) {
  const [items, setItems] = useState<CardReaction[]>(initial);
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggle = async (emoji: string) => {
    if (!membershipId || busy) return;
    setPicking(false);
    setError(null);
    const had = items.find((r) => r.emoji === emoji)?.mine ?? false;
    const before = items;
    // Show it straight away; put it back if the save fails.
    setItems((list) => {
      const found = list.find((r) => r.emoji === emoji);
      if (had) return list.map((r) => (r.emoji === emoji ? { ...r, count: r.count - 1, mine: false } : r)).filter((r) => r.count > 0);
      if (found) return list.map((r) => (r.emoji === emoji ? { ...r, count: r.count + 1, mine: true } : r));
      return [...list, { emoji, count: 1, mine: true }];
    });
    setBusy(true);
    const supabase = createClient();
    const { error: err } = had
      ? await supabase.from("card_reactions").delete().eq("card_id", cardId).eq("membership_id", membershipId).eq("emoji", emoji)
      : await supabase.from("card_reactions").insert({ card_id: cardId, set_id: setId, membership_id: membershipId, emoji });
    setBusy(false);
    if (err) {
      setItems(before);
      setError("That didn't save. Try again.");
    }
  };

  return (
    <div className="mt-2 px-1">
      <div className="flex flex-wrap items-center gap-1.5">
        {items.map((r) => (
          <button
            key={r.emoji}
            type="button"
            onClick={() => toggle(r.emoji)}
            disabled={!membershipId}
            aria-pressed={r.mine}
            aria-label={`${r.emoji} ${r.count}${r.mine ? ", including you. Tap to remove yours" : ". Tap to react"}`}
            className={`inline-flex h-8 items-center gap-1 rounded-full border px-2.5 text-sm transition ${
              r.mine
                ? "border-[var(--color-brand)] bg-[var(--color-brand-soft)] text-[var(--color-brand-deep)]"
                : "border-[var(--color-line)] bg-[var(--color-surface)] hover:border-[var(--color-line-strong)]"
            }`}
          >
            <span aria-hidden="true">{r.emoji}</span>
            <span className="tabular text-xs font-semibold">{r.count}</span>
          </button>
        ))}
        {membershipId ? (
          <button
            type="button"
            onClick={() => setPicking((p) => !p)}
            aria-expanded={picking}
            className="inline-flex h-8 items-center gap-1 rounded-full border border-dashed border-[var(--color-line-strong)] px-2.5 text-xs font-semibold text-[var(--color-muted)] hover:text-[var(--color-ink)]"
          >
            <span aria-hidden="true">🙂</span> React
          </button>
        ) : null}
      </div>
      {picking ? (
        <div role="group" aria-label="Pick a reaction" className="mt-1.5 inline-flex gap-1 rounded-full border border-[var(--color-line)] bg-[var(--color-surface)] p-1 shadow-sm">
          {QUICK.map((e) => (
            <button
              key={e}
              type="button"
              onClick={() => toggle(e)}
              className="grid h-9 w-9 place-items-center rounded-full text-lg transition hover:bg-[var(--color-surface-2)]"
              aria-label={`React ${e}`}
            >
              {e}
            </button>
          ))}
        </div>
      ) : null}
      {error ? <p role="status" className="mt-1 text-xs text-[var(--color-critical-ink)]">{error}</p> : null}
    </div>
  );
}
