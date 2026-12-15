"use client";

import { useEffect, useState } from "react";
import { GreetingCard } from "@/components/celebrations/greeting-card";
import { RemoveCardButton } from "@/components/celebrations/remove-card-button";
import { IconChevron } from "@/components/icons";
import { CardReactions, type CardReaction } from "@/components/celebrations/card-reactions";

export interface WallCard {
  id: string;
  occasion: string;
  design: string;
  message: string;
  from: string;
  fromHref: string | null;
  when: string;
  canRemove: boolean;
  mine: boolean;
  /** The member's pinned favourite; shown first with a label. */
  pinned?: boolean;
  /** Emoji reactions, when the wall supports them. */
  reactions?: CardReaction[];
}

/** Cards shown before "Show all": 3 on phones, 6 on wider screens. */
const PHONE = 3;
const WIDE = 6;
/** Messages longer than this get "Read more". */
const LONG = 220;

/**
 * The cards on a profile. Shows the latest few, expands to all of them, and
 * the whole section can be folded away. The fold is remembered per device.
 */
export function CardWall({
  title,
  hint,
  cards,
  empty,
  storageKey,
  startOpen = true,
  className = "mt-6",
  note,
  reactable,
}: {
  /** Lets viewers react with an emoji; the card's sender is notified. */
  reactable?: { setId: string; membershipId: string | null };
  title: string;
  hint?: string;
  cards: WallCard[];
  empty: string;
  /** Remembers folded/unfolded on this device. */
  storageKey: string;
  startOpen?: boolean;
  className?: string;
  /** Small line under the title, e.g. "Only you can see these". */
  note?: string;
}) {
  const [open, setOpen] = useState(startOpen);
  const [all, setAll] = useState(false);
  const [readMore, setReadMore] = useState<Set<string>>(new Set());

  useEffect(() => {
    const target = window.location.hash.startsWith("#card-") ? window.location.hash.slice(1) : null;
    if (target) {
      setOpen(true);
      setAll(true);
      window.setTimeout(() => document.getElementById(target)?.scrollIntoView({ behavior: "smooth", block: "center" }), 150);
      return;
    }
    try {
      const saved = window.localStorage.getItem(storageKey);
      if (saved === "closed") setOpen(false);
      if (saved === "open") setOpen(true);
    } catch {
      /* storage unavailable */
    }
  }, [storageKey]);

  const toggle = () => {
    const next = !open;
    setOpen(next);
    try {
      window.localStorage.setItem(storageKey, next ? "open" : "closed");
    } catch {
      /* storage unavailable */
    }
  };

  const hiddenOnPhone = Math.max(0, cards.length - PHONE);
  const hiddenWide = Math.max(0, cards.length - WIDE);

  return (
    <section id="cards" className={`scroll-mt-24 ${className}`} data-testid="card-wall">
      <div className="mb-3 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 className="t-h3">{title}</h2>
          {hint ? <p className="mt-0.5 text-sm text-[var(--color-muted)]">{hint}</p> : null}
          {note ? <p className="mt-0.5 text-xs text-[var(--color-subtle)]">{note}</p> : null}
        </div>
        {cards.length ? (
          <button
            type="button"
            onClick={toggle}
            aria-expanded={open}
            aria-controls="card-wall-list"
            className="btn btn-quiet btn-sm shrink-0"
          >
            {open ? "Hide" : `Show ${cards.length === 1 ? "card" : "cards"}`}
            <IconChevron size={15} className={`transition-transform ${open ? "-rotate-90" : "rotate-90"}`} />
          </button>
        ) : null}
      </div>

      {!cards.length ? (
        <p className="card p-5 text-center text-sm text-[var(--color-muted)]">{empty}</p>
      ) : open ? (
        <>
          <ul id="card-wall-list" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {cards.map((c, i) => {
              // Collapsed: phones see the first 3, wider screens the first 6.
              const hide = all ? "" : i >= WIDE ? "hidden" : i >= PHONE ? "hidden sm:block" : "";
              const long = c.message.length > LONG;
              const expanded = readMore.has(c.id);
              return (
                <li key={c.id} id={`card-${c.id}`} className={`relative scroll-mt-24 ${hide}`} data-testid="wall-card">
                  {c.canRemove ? <RemoveCardButton cardId={c.id} mine={c.mine} /> : null}
                  {c.pinned ? (
                    <span className="mb-1 inline-flex items-center gap-1 px-1 text-[0.7rem] font-semibold text-[var(--color-brand-dark)]">📌 Pinned</span>
                  ) : null}
                  <GreetingCard
                    compact
                    clamp={long && !expanded}
                    design={c.design}
                    occasion={c.occasion}
                    message={c.message}
                    from={c.from}
                    fromHref={c.fromHref}
                    when={c.when}
                  />
                  {long ? (
                    <button
                      type="button"
                      onClick={() =>
                        setReadMore((s) => {
                          const n = new Set(s);
                          if (n.has(c.id)) n.delete(c.id);
                          else n.add(c.id);
                          return n;
                        })
                      }
                      className="mt-1 px-1 text-xs font-semibold text-[var(--color-brand-dark)] hover:underline"
                    >
                      {expanded ? "Show less" : "Read more"}
                    </button>
                  ) : null}
                  {reactable ? (
                    <CardReactions cardId={c.id} setId={reactable.setId} membershipId={c.mine ? null : reactable.membershipId} initial={c.reactions ?? []} />
                  ) : null}
                </li>
              );
            })}
          </ul>
          {hiddenOnPhone > 0 ? (
            <div className={`mt-3 text-center ${hiddenWide > 0 || all ? "" : "sm:hidden"}`}>
              <button type="button" onClick={() => setAll((a) => !a)} className="btn btn-ghost btn-sm" data-testid="wall-show-all">
                {all ? "Show fewer" : `Show all ${cards.length} cards`}
              </button>
            </div>
          ) : null}
        </>
      ) : null}
    </section>
  );
}
