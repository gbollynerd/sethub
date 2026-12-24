"use client";

import { useEffect, useState } from "react";
import { CardFront, Envelope } from "@/components/celebrations/greeting-card";
import { CardViewer } from "@/components/celebrations/card-viewer";
import { IconChevron } from "@/components/icons";
import type { CardReaction } from "@/components/celebrations/card-reactions";
import { prefLocal } from "@/lib/consent";
import { occasionFor, readDesign } from "@/lib/card-designs";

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
  /** Sent to the viewer in the last two weeks: arrives sealed until they open it. */
  fresh?: boolean;
  /** The member's pinned favourite; shown first with a label. */
  pinned?: boolean;
  /** Emoji reactions, when the wall supports them. */
  reactions?: CardReaction[];
}

/** Cards shown before "Show all": 4 on phones, 8 on wider screens. */
const PHONE = 4;
const WIDE = 8;
/** Envelopes opened on this device. */
const OPENED_KEY = "sh-cards-opened";

function readOpened(): string[] {
  try {
    const v = JSON.parse(prefLocal.get(OPENED_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

/**
 * The cards on a profile, stood up front-side out. Shows the latest few,
 * expands to all of them, and the whole section can be folded away. The fold
 * is remembered per device.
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
  to,
  year,
  setLabel,
}: {
  /** Whose cards these are (first name), for the words on the fronts. */
  to: string;
  year?: number | null;
  setLabel: string;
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
  const [viewing, setViewing] = useState<{ id: string; sealed: boolean } | null>(null);
  const [reacted, setReacted] = useState<Record<string, CardReaction[]>>({});
  // Known only in the browser, so a new card stays blank until it's read.
  const [opened, setOpened] = useState<Set<string> | null>(null);
  useEffect(() => setOpened(new Set(readOpened())), []);

  const isSealed = (c: WallCard) => Boolean(c.fresh && opened && !opened.has(c.id));
  const markOpened = (id: string) => {
    const next = [...readOpened().filter((x) => x !== id), id].slice(-300);
    setOpened(new Set(next));
    try {
      prefLocal.set(OPENED_KEY, JSON.stringify(next));
    } catch {
      /* storage unavailable: it will simply be sealed again next time */
    }
  };
  const viewed = viewing ? cards.find((c) => c.id === viewing.id) ?? null : null;
  const following = viewed ? cards[cards.indexOf(viewed) + 1] ?? null : null;

  useEffect(() => {
    const target = window.location.hash.startsWith("#card-") ? window.location.hash.slice(1) : null;
    if (target) {
      setOpen(true);
      setAll(true);
      window.setTimeout(() => document.getElementById(target)?.scrollIntoView({ behavior: "smooth", block: "center" }), 150);
      return;
    }
    try {
      const saved = prefLocal.get(storageKey);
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
      prefLocal.set(storageKey, next ? "open" : "closed");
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
          <ul id="card-wall-list" className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-4">
            {cards.map((c, i) => {
              // Collapsed: phones see the first few, wider screens a few more.
              const hide = all ? "" : i >= WIDE ? "hidden" : i >= PHONE ? "hidden sm:block" : "";
              const { front } = readDesign(c.design, c.occasion);
              const occasion = occasionFor(c.occasion);
              const sealed = isSealed(c);
              const reactions = reacted[c.id] ?? c.reactions ?? [];
              return (
                <li key={c.id} id={`card-${c.id}`} className={`min-w-0 scroll-mt-24 ${hide}`} data-testid="wall-card">
                  <button
                    type="button" onClick={() => setViewing({ id: c.id, sealed })} data-testid="wall-card-open"
                    className="group block w-full rounded-[6px] text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--color-brand)]"
                  >
                    {sealed ? (
                      <span className="grid aspect-[3/4] w-full place-items-center rounded-[6px] border border-[var(--color-line)] bg-[var(--color-surface-2)] p-2.5">
                        <Envelope to={`To ${to}`} set={setLabel} from={c.from} className="-rotate-3 drop-shadow-md transition duration-300 group-hover:rotate-0" />
                      </span>
                    ) : (
                      <CardFront
                        front={front.key} context={{ first: to, year, occasion: occasion.key }}
                        className={`card-shadow transition duration-300 group-hover:-translate-y-1 ${c.fresh && !opened ? "opacity-0" : ""}`}
                      />
                    )}
                    <span className="mt-3 block break-words text-sm font-semibold leading-snug">{c.from}</span>
                    <span className="mt-0.5 block text-xs text-[var(--color-muted)]">{sealed ? "Sealed" : occasion.label} · {c.when}</span>
                  </button>
                  {c.pinned || reactions.length ? (
                    <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-[var(--color-muted)]">
                      {c.pinned ? <span className="chip chip-brand">Pinned</span> : null}
                      {reactions.map((r) => (
                        <span key={r.emoji} className="chip tabular" aria-label={`${r.emoji} ${r.count}`}>{r.emoji} {r.count}</span>
                      ))}
                    </p>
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
      {viewing && viewed ? (
        <CardViewer
          key={viewed.id} card={viewed} sealed={viewing.sealed} to={to} year={year} setLabel={setLabel}
          reactable={reactable} reactions={reacted[viewed.id] ?? viewed.reactions ?? []}
          onReactions={(r) => setReacted((s) => ({ ...s, [viewed.id]: r }))}
          onOpened={() => markOpened(viewed.id)}
          onNext={following ? () => setViewing({ id: following.id, sealed: isSealed(following) }) : undefined} onClose={() => setViewing(null)}
        />
      ) : null}
    </section>
  );
}
