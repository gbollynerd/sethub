"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";

export interface CardReaction {
  emoji: string;
  count: number;
  mine: boolean;
}

const QUICK = ["❤️", "😂", "🙏", "🎉", "😍", "👍"];

/**
 * Emoji reactions under a greeting card. Each person has one reaction:
 * tap an emoji to react, another to change it, the same one to take it back. The card's sender is told who reacted (by the
 * database, with a link back to the card).
 */
export function CardReactions({
  cardId,
  setId,
  membershipId,
  initial,
  onChange,
}: {
  cardId: string;
  setId: string;
  /** The viewer's membership in this set; reacting needs one. Null for the
   *  card's sender, who sees the reactions but can't add any. */
  membershipId: string | null;
  initial: CardReaction[];
  /** Told of every change, so the wall behind stays in step. */
  onChange?: (r: CardReaction[]) => void;
}) {
  const [items, setItems] = useState<CardReaction[]>(initial);
  const changed = useRef(onChange);
  changed.current = onChange;
  useEffect(() => { changed.current?.(items); }, [items]);
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // One reaction each: tapping your emoji removes it, tapping another one
  // switches to it.
  const myEmoji = items.find((r) => r.mine)?.emoji ?? null;

  const choose = async (emoji: string) => {
    if (!membershipId || busy) return;
    setPicking(false);
    setError(null);
    const before = items;
    const removing = myEmoji === emoji;
    // Show it straight away; put it back if the save fails.
    setItems((list) => {
      let next = list;
      if (myEmoji) next = next.map((r) => (r.emoji === myEmoji ? { ...r, count: r.count - 1, mine: false } : r));
      if (!removing) {
        next = next.some((r) => r.emoji === emoji)
          ? next.map((r) => (r.emoji === emoji ? { ...r, count: r.count + 1, mine: true } : r))
          : [...next, { emoji, count: 1, mine: true }];
      }
      return next.filter((r) => r.count > 0);
    });
    setBusy(true);
    const supabase = createClient();
    const mine = supabase.from("card_reactions");
    const { error: err } = removing
      ? await mine.delete().eq("card_id", cardId).eq("membership_id", membershipId)
      : myEmoji
        ? await mine.update({ emoji }).eq("card_id", cardId).eq("membership_id", membershipId)
        : await mine.insert({ card_id: cardId, set_id: setId, membership_id: membershipId, emoji });
    setBusy(false);
    if (err) {
      setItems(before);
      setError("That didn't save. Try again.");
    }
  };

  // Close the picker on a tap elsewhere or Escape.
  const wrapRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!picking) return;
    const away = (e: PointerEvent) => { if (!wrapRef.current?.contains(e.target as Node)) setPicking(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); setPicking(false); } };
    document.addEventListener("pointerdown", away);
    // First in line, so Escape closes the picker and not the card around it.
    document.addEventListener("keydown", esc, true);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc, true);
    };
  }, [picking]);

  // Nothing to show for the card's sender until someone reacts.
  if (!membershipId && items.length === 0) return null;

  return (
    <div ref={wrapRef} className="relative">
      <div className="flex flex-wrap items-center justify-center gap-1.5">
        {items.map((r) => (
          <button
            key={r.emoji}
            type="button"
            // Your own reaction opens the picker (to change or remove it);
            // anyone else's adds or switches to that emoji in one tap.
            onClick={() => (r.mine ? setPicking((p) => !p) : choose(r.emoji))}
            disabled={!membershipId}
            aria-pressed={r.mine}
            aria-expanded={r.mine ? picking : undefined}
            aria-label={`${r.emoji} ${r.count}${r.mine ? ", your reaction. Change or remove it" : myEmoji ? `. Switch to ${r.emoji}` : ". React with this too"}`}
            className={`inline-flex h-10 items-center gap-1 rounded-full border px-3 text-sm transition active:scale-95 disabled:cursor-default ${
              r.mine
                ? "border-[var(--color-brand)] bg-[var(--color-brand-soft)] text-[var(--color-brand-deep)]"
                : "border-[var(--color-line)] bg-[var(--color-surface)] text-[var(--color-ink)] enabled:hover:border-[var(--color-line-strong)]"
            }`}
          >
            <span aria-hidden="true">{r.emoji}</span>
            <span className="tabular text-xs font-semibold">{r.count}</span>
          </button>
        ))}
        {membershipId && !myEmoji ? (
          <button
            type="button"
            onClick={() => setPicking((p) => !p)}
            aria-expanded={picking}
            className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[var(--color-line)] bg-[var(--color-surface)] px-4 text-sm font-semibold text-[var(--color-ink)] transition hover:border-[var(--color-line-strong)] active:scale-95"
          >
            {/* smiley with a plus */}
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
              <path d="M20.5 11.5a8.5 8.5 0 1 1-6.2-8.2" />
              <path d="M8.5 14.5a4.5 4.5 0 0 0 7 0" />
              <circle cx="9" cy="10" r="0.6" fill="currentColor" />
              <circle cx="15" cy="10" r="0.6" fill="currentColor" />
              <path d="M19 2.5v5M16.5 5h5" />
            </svg>
            React
          </button>
        ) : null}
      </div>
      {picking ? (
        <div className="absolute bottom-full left-1/2 z-20 mb-2 -translate-x-1/2">
        <div
          role="group"
          aria-label={myEmoji ? "Change or remove your reaction" : "Choose a reaction"}
          className="sheet-up flex gap-0.5 rounded-full border border-[var(--color-line)] bg-[var(--color-surface)] p-1 shadow-lg"
        >
          {QUICK.map((e) => {
            const current = myEmoji === e;
            return (
              <button
                key={e}
                type="button"
                onClick={() => choose(e)}
                aria-pressed={current}
                aria-label={current ? `Remove your ${e}` : myEmoji ? `Switch to ${e}` : `React ${e}`}
                className={`relative grid h-10 w-10 place-items-center rounded-full text-xl transition hover:scale-110 active:scale-95 ${current ? "bg-[var(--color-brand-soft)]" : "hover:bg-[var(--color-surface-2)]"}`}
              >
                {e}
                {current ? (
                  // Tapping your current one takes it back.
                  <span aria-hidden="true" className="absolute -right-0.5 -top-0.5 grid h-4 w-4 place-items-center rounded-full bg-[var(--color-inverse)] text-[0.6rem] font-bold leading-none text-[var(--color-on-inverse)]">×</span>
                ) : null}
              </button>
            );
          })}
        </div>
        </div>
      ) : null}
      {error ? <p role="status" className="mt-2 rounded-full bg-[var(--color-surface)] px-3 py-1 text-center text-xs text-[var(--color-critical-ink)]">{error}</p> : null}
    </div>
  );
}
