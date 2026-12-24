"use client";

import { useEffect, useRef, useState } from "react";
import { useDialog } from "@/lib/use-dialog";
import { Portal, useModal } from "@/components/portal";
import { Alert, Spinner } from "@/components/forms";
import { IconClose, IconDownload } from "@/components/icons";
import { CardFront, CardMessage, Envelope } from "@/components/celebrations/greeting-card";
import { CardReactions, type CardReaction } from "@/components/celebrations/card-reactions";
import { RemoveCardButton } from "@/components/celebrations/remove-card-button";
import { frontText, occasionFor, readDesign, type CardContext } from "@/lib/card-designs";
import { saveCardPicture } from "@/lib/card-picture";
import type { WallCard } from "@/components/celebrations/card-wall";

/**
 * One card, held up. A card its owner hasn't opened arrives as a sealed
 * envelope; every card shows its front first, then opens to the message.
 */
export function CardViewer({
  card, sealed, to, year, setLabel, reactable, reactions, onReactions, onOpened, onNext, onClose,
}: {
  card: WallCard;
  sealed: boolean;
  to: string;
  year?: number | null;
  setLabel: string;
  reactable?: { setId: string; membershipId: string | null };
  reactions: CardReaction[];
  onReactions: (r: CardReaction[]) => void;
  /** The envelope was opened. */
  onOpened: () => void;
  /** Shows the card after this one, when there is one. */
  onNext?: () => void;
  onClose: () => void;
}) {
  const [stage, setStage] = useState<"envelope" | "front" | "inside">(sealed ? "envelope" : "front");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ref = useDialog(true, onClose);
  useModal(true, onClose);

  const occasion = occasionFor(card.occasion);
  const { front } = readDesign(card.design, card.occasion);
  const context: CardContext = { first: to, year, occasion: occasion.key };
  const open = stage === "inside";

  // The button just pressed is gone after each step, so move focus on to what
  // replaced it. Opening a card lands on the message, which is then read out.
  const main = useRef<HTMLButtonElement>(null);
  const page = useRef<HTMLDivElement>(null);
  const moved = useRef(false);
  const go = (s: "front" | "inside") => { moved.current = true; setStage(s); };
  useEffect(() => {
    if (!moved.current) return;
    ref.current?.scrollTo({ top: 0 });
    (stage === "inside" ? page.current : main.current)?.focus({ preventScroll: true });
  }, [stage, ref]);

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await saveCardPicture({ design: card.design, context, message: card.message, from: card.from, setLabel });
    } catch (e) {
      setError(e instanceof Error ? e.message : "The picture didn't save. Try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Portal>
      <div
        ref={ref} role="dialog" aria-modal="true" aria-label={`${occasion.label} card from ${card.from}`}
        className="fixed inset-0 z-[80] overflow-y-auto overflow-x-hidden bg-[var(--color-brand-panel)] text-white"
      >
        <div className="flex min-h-full flex-col">
        <div className="sticky top-0 z-10 flex shrink-0 justify-end bg-[var(--color-brand-panel)] px-3 pb-2 pt-[calc(0.5rem+env(safe-area-inset-top))]">
          <button type="button" onClick={onClose} aria-label="Close card" className="grid h-11 w-11 place-items-center rounded-full bg-black/30 text-white transition hover:bg-black/45">
            <IconClose size={18} />
          </button>
        </div>
        <div className="mx-auto flex w-full max-w-[24rem] flex-1 flex-col items-center justify-center gap-7 px-5 pb-[calc(2rem+env(safe-area-inset-bottom))] pt-3">
          {stage === "envelope" ? (
            <>
              <Envelope to={`To ${to}`} set={setLabel} from={card.from} className="envelope-in drop-shadow-xl" />
              <div className="text-center">
                <h2 className="t-h2">Something came for you</h2>
                <p className="mt-2">{card.from} sent you a card.</p>
              </div>
              <button type="button" onClick={() => { go("front"); onOpened(); }} className="btn btn-lg bg-white text-[var(--color-brand-fixed)] hover:bg-white/90">Open the envelope</button>
            </>
          ) : (
            <>
              <div className="relative w-full" style={{ perspective: "1400px" }}>
                {/* As tall as the front, or taller for a long message once open. */}
                <div className="grid">
                  <span aria-hidden="true" className="col-start-1 row-start-1 block aspect-[3/4] w-full" />
                  <div
                    ref={page} tabIndex={-1} role="group" aria-label={`Inside, from ${card.from}`} inert={!open}
                    className={`card-shadow col-start-1 row-start-1 grid min-w-0 rounded-[6px] outline-none ${open ? "" : "h-0 min-h-full overflow-hidden"}`}
                  >
                    <CardMessage design={card.design} occasion={card.occasion} message={card.message} from={card.from} fromHref={card.fromHref} when={card.when} />
                  </div>
                </div>
                <button
                  type="button" onClick={() => go("inside")} data-open={open} inert={open}
                  aria-label={`${frontText(front.key, context)}. Open the card`}
                  className="card-cover absolute inset-x-0 top-0 block w-full rounded-[6px]"
                >
                  <CardFront front={front.key} context={context} className="card-shadow" />
                </button>
              </div>
              {error ? <Alert tone="error">{error}</Alert> : null}
              {open ? (
                <div className="flex w-full flex-col items-center gap-4">
                  {reactable ? (
                    <CardReactions cardId={card.id} setId={reactable.setId} membershipId={card.mine ? null : reactable.membershipId} initial={reactions} onChange={onReactions} />
                  ) : null}
                  {onNext ? <button type="button" onClick={onNext} className="btn bg-white text-[var(--color-brand-fixed)] hover:bg-white/90">Next card</button> : null}
                  <div className="flex flex-wrap justify-center gap-2">
                    <button type="button" onClick={() => go("front")} className="btn btn-sm border-white/40 text-white hover:bg-white/10">See the front</button>
                    <button type="button" onClick={save} disabled={saving} className="btn btn-sm border-white/40 text-white hover:bg-white/10">
                      {saving ? <Spinner size={15} /> : <IconDownload size={15} />} Save picture
                    </button>
                    {card.canRemove ? <RemoveCardButton cardId={card.id} mine={card.mine} onRemoved={onClose} onError={setError} /> : null}
                  </div>
                </div>
              ) : (
                <button ref={main} type="button" onClick={() => go("inside")} className="btn btn-lg bg-white text-[var(--color-brand-fixed)] hover:bg-white/90">Open the card</button>
              )}
            </>
          )}
        </div>
        </div>
      </div>
    </Portal>
  );
}
