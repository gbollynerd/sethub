"use client";

import { useDialog } from "@/lib/use-dialog";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Alert, Spinner } from "@/components/forms";
import { confirmDialog } from "@/lib/confirm-dialog";
import { IconChevron, IconClose, IconDownload, IconHeart, IconSend } from "@/components/icons";
import { CardFront, CardInside, Envelope } from "@/components/celebrations/greeting-card";
import { CARD_FRONTS, FRONTS_FOR, INKS, OCCASIONS, SUGGESTED, designValue, frontText, occasionFor, type CardContext, type OccasionKey } from "@/lib/card-designs";
import { saveCardPicture } from "@/lib/card-picture";
import { Portal, useModal } from "@/components/portal";

/**
 * Longest card message. Chosen to fit the page inside the card, the saved
 * picture and the notification without being cut.
 */
export const CARD_MESSAGE_MAX = 200;
/** Line breaks eat lines on the card, so cap them too. */
const CARD_MAX_LINES = 6;

/** Choose a front, then write inside it. */
export function CardStudio({
  setId,
  recipientMembershipId,
  myMembershipId,
  recipientName,
  myName,
  setLabel,
  year,
  defaultOccasion = "birthday",
  buttonLabel,
}: {
  setId: string;
  recipientMembershipId: string;
  myMembershipId: string;
  recipientName: string;
  myName: string;
  setLabel: string;
  /** The set's graduation year, printed on some fronts. */
  year?: number | null;
  defaultOccasion?: string;
  buttonLabel?: string;
}) {
  const router = useRouter();
  const first = recipientName.split(" ")[0];
  const ideas = (k: OccasionKey) => SUGGESTED[k].map((s) => s.replace("{first}", first));
  const startAt = occasionFor(defaultOccasion).key;

  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<"front" | "inside" | "sent">("front");
  const [occasion, setOccasion] = useState<OccasionKey>(startAt);
  const [front, setFront] = useState(FRONTS_FOR[startAt][0]);
  const [ink, setInk] = useState<string>(INKS[0].key);
  const [message, setMessage] = useState(ideas(startAt)[0]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [pending, start] = useTransition();

  const close = () => setOpen(false);
  const dialogRef = useDialog(open, close);
  useModal(open, close);
  const sheet = useRef<HTMLDivElement>(null);
  const rail = useRef<HTMLDivElement>(null);
  const sendButton = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  const context: CardContext = { first, year, occasion };
  const fronts = FRONTS_FOR[occasion];
  const chosen = CARD_FRONTS[front];
  const at = fronts.indexOf(front);
  const design = designValue(front, ink);

  // Each step starts at its top, with its heading announced.
  const moved = useRef(false);
  useEffect(() => {
    if (!moved.current) return;
    sheet.current?.scrollTo({ top: 0 });
    heading.current?.focus({ preventScroll: true });
  }, [step]);
  const go = (s: "front" | "inside" | "sent") => { moved.current = true; setError(null); setStep(s); };

  const pickOccasion = (k: OccasionKey) => {
    // Swap the suggestion for the new occasion's; never throw away their own words.
    if (!message.trim() || ideas(occasion).includes(message)) setMessage(ideas(k)[0]);
    setOccasion(k);
    setFront(FRONTS_FOR[k][0]);
    rail.current?.scrollTo({ left: 0 });
  };

  /** Bring a front to the middle of the row. */
  const show = (key: string) => {
    setFront(key);
    const el = rail.current?.querySelector<HTMLElement>(`[data-front="${key}"]`);
    if (el && rail.current) {
      rail.current.scrollTo({
        left: el.offsetLeft - (rail.current.clientWidth - el.clientWidth) / 2,
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
      });
    }
  };
  /** Swiping settles on the front nearest the middle. */
  const settle = useRef(0);
  const onRail = () => {
    window.clearTimeout(settle.current);
    settle.current = window.setTimeout(() => {
      const r = rail.current;
      if (!r) return;
      const mid = r.scrollLeft + r.clientWidth / 2;
      let best = front, gap = Infinity;
      r.querySelectorAll<HTMLElement>("[data-front]").forEach((el) => {
        const d = Math.abs(el.offsetLeft + el.clientWidth / 2 - mid);
        if (d < gap) { gap = d; best = el.dataset.front!; }
      });
      setFront(best);
    }, 110);
  };
  useEffect(() => () => window.clearTimeout(settle.current), []);

  /** Keep within the character and line limits, even when pasting. */
  const changeMessage = (v: string) => {
    const lines = v.split("\n");
    const capped = lines.length > CARD_MAX_LINES ? lines.slice(0, CARD_MAX_LINES).join("\n") : v;
    setMessage(capped.slice(0, CARD_MESSAGE_MAX));
  };
  const nextIdea = () => {
    const list = ideas(occasion);
    changeMessage(list[(list.indexOf(message) + 1) % list.length]);
  };
  const count = message.length;
  const left = CARD_MESSAGE_MAX - count;

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await saveCardPicture({ design, context, message: message.trim(), from: myName, setLabel });
    } catch (e) {
      setError(e instanceof Error ? e.message : "The picture didn't save. Try again.");
    } finally {
      setSaving(false);
    }
  };

  const send = async () => {
    setError(null);
    if (!message.trim()) {
      setError("Your card is blank. Write a message, then send it.");
      document.getElementById("card-msg")?.focus();
      return;
    }
    const ok = await confirmDialog({
      title: `Send this card to ${first}?`,
      message: `We'll let ${first} know. You can still take it back later from ${first}'s profile.`,
      confirmLabel: "Send card",
      cancelLabel: "Keep editing",
      tone: "default",
    });
    if (!ok) return;
    start(async () => {
      const { error: err } = await createClient().from("greeting_cards").insert({
        set_id: setId,
        recipient_membership_id: recipientMembershipId,
        sender_membership_id: myMembershipId,
        occasion,
        design,
        message: message.trim(),
      });
      if (err) {
        setError("Your card didn't send. Check your connection and try again. Your message is still here.");
        window.setTimeout(() => sendButton.current?.focus(), 50);
        return;
      }
      go("sent");
      router.refresh();
    });
  };

  const begin = () => {
    if (step === "sent") {
      setStep("front");
      setMessage(ideas(occasion)[0]);
    }
    moved.current = false;
    setError(null);
    setOpen(true);
  };

  return (
    <>
      <button type="button" onClick={begin} className="btn btn-primary btn-sm">
        <IconHeart size={15} /> {buttonLabel ?? "Send a card"}
      </button>

      {open ? (
        <Portal>
          <div ref={dialogRef} className="fixed inset-0 z-[80] flex items-end justify-center text-[var(--color-ink)] sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label="Send a card">
            <button type="button" tabIndex={-1} aria-label="Close" onClick={close} className="absolute inset-0 bg-[var(--color-scrim)] backdrop-blur-sm" />
            <div
              className="sheet-up relative flex max-h-[94dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-[1.6rem] bg-[var(--color-canvas)] shadow-2xl sm:rounded-[var(--radius-xl)]"
            >
              <div className="flex shrink-0 items-start justify-between gap-3 px-5 pb-3 pt-5 sm:px-6 sm:pt-6">
                <div className="min-w-0">
                  <h2 ref={heading} tabIndex={-1} className="t-h2 outline-none">
                    {step === "front" ? "Choose a card" : step === "inside" ? "Write inside" : "Card sent"}
                  </h2>
                  <p className="mt-0.5 text-sm text-[var(--color-muted)]" role={step === "sent" ? "status" : undefined}>
                    {step === "sent" ? `We've let ${first} know. It's sealed and waiting on ${first}'s profile.` : `For ${recipientName}`}
                  </p>
                </div>
                <button type="button" onClick={close} className="btn btn-ghost btn-icon shrink-0" aria-label="Close">
                  <IconClose size={17} />
                </button>
              </div>

              {/* The middle scrolls; the title and the main button stay put. */}
              <div ref={sheet} className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-5 pb-4 pt-1 sm:px-6">
              {step === "front" ? (
                <>
                  <div className="flex flex-wrap gap-1.5" role="group" aria-label="Occasion">
                    {OCCASIONS.map((o) => (
                      <button
                        key={o.key} type="button" onClick={() => pickOccasion(o.key)} aria-pressed={occasion === o.key}
                        className={`min-h-10 rounded-full border px-3.5 text-[0.8rem] font-semibold ${occasion === o.key ? "border-transparent bg-[var(--color-inverse)] text-[var(--color-on-inverse)]" : "border-[var(--color-line-strong)] bg-[var(--color-surface)]"}`}
                      >
                        {o.label}
                      </button>
                    ))}
                  </div>
                  <div
                    ref={rail} onScroll={onRail} role="group" aria-label="Card fronts"
                    className="no-scrollbar relative -mx-5 mt-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-[21%] pb-6 pt-1 sm:-mx-6 sm:px-[24%]"
                  >
                    {fronts.map((k) => (
                      <button
                        key={k} type="button" data-front={k} onClick={() => show(k)}
                        aria-pressed={front === k} aria-label={`${frontText(k, context)}. ${CARD_FRONTS[k].name} card`}
                        className={`w-full shrink-0 snap-center rounded-[6px] transition duration-300 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--color-brand)] ${front === k ? "" : "scale-[0.88]"}`}
                      >
                        <CardFront front={k} context={context} className="card-shadow" />
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <button type="button" onClick={() => show(fronts[at - 1])} disabled={at === 0} aria-label="Previous card" className="btn btn-ghost btn-icon shrink-0 disabled:opacity-40">
                      <IconChevron size={17} className="rotate-180" />
                    </button>
                    <div className="min-w-0 text-center" aria-live="polite">
                      <p className="t-h3">{chosen.name}</p>
                      <p className="mt-1 text-sm text-[var(--color-muted)]">{chosen.about}</p>
                      <p className="mt-0.5 text-xs text-[var(--color-subtle)]">{at + 1} of {fronts.length}</p>
                    </div>
                    <button type="button" onClick={() => show(fronts[at + 1])} disabled={at === fronts.length - 1} aria-label="Next card" className="btn btn-ghost btn-icon shrink-0 disabled:opacity-40">
                      <IconChevron size={17} />
                    </button>
                  </div>
                </>
              ) : step === "inside" ? (
                <>
                  <div className="card-shadow mx-auto max-w-[22rem] rounded-[6px]">
                    <CardInside spine={chosen.spine} className="min-h-[21rem]">
                      <label className="sr-only" htmlFor="card-msg">Your message</label>
                      <textarea
                        id="card-msg" rows={7} maxLength={CARD_MESSAGE_MAX}
                        value={message} onChange={(e) => changeMessage(e.target.value)} aria-describedby="card-msg-count"
                        placeholder="Write something only a classmate would know."
                        className="w-full flex-1 resize-none rounded-[4px] bg-transparent leading-[1.5] outline-none placeholder:text-[var(--color-muted)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--color-brand)]"
                        style={{ fontFamily: "var(--font-hand)", fontSize: "1.35rem", color: INKS.find((k) => k.key === ink)?.color }}
                      />
                      <p className="mt-3 break-words text-[1.4rem] font-bold leading-tight" style={{ fontFamily: "var(--font-hand)", color: INKS.find((k) => k.key === ink)?.color }}>{myName}</p>
                    </CardInside>
                  </div>
                  <div className="mx-auto mt-3 flex max-w-[22rem] items-center justify-between gap-3">
                    <div className="-ml-2 flex" role="group" aria-label="Pen colour">
                      {INKS.map((k) => (
                        <button key={k.key} type="button" onClick={() => setInk(k.key)} aria-pressed={ink === k.key} aria-label={`${k.label} pen`} title={k.label} className="grid h-11 w-11 place-items-center rounded-full">
                          <span
                            className={`h-6 w-6 rounded-full ring-2 ring-offset-2 ring-offset-[var(--color-canvas)] ${ink === k.key ? "ring-[var(--color-brand)]" : "ring-[var(--color-line-strong)]"}`}
                            style={{ background: k.color }}
                          />
                        </button>
                      ))}
                    </div>
                    <p
                      id="card-msg-count"
                      className={`text-right text-xs tabular ${left <= 0 ? "font-semibold text-[var(--color-critical-ink)]" : left <= 20 ? "font-medium text-[var(--color-caution-ink)]" : "text-[var(--color-subtle)]"}`}
                    >
                      {count}/{CARD_MESSAGE_MAX}<span className="sr-only"> characters</span>{left <= 0 ? ", that's the limit" : ""}
                    </p>
                    {/* Spoken only near the end, not on every letter. */}
                    <span className="sr-only" aria-live="polite">{left <= 0 ? "You've reached the limit" : left <= 20 ? "Fewer than 20 characters left" : ""}</span>
                  </div>
                  <div className="mx-auto mt-1 max-w-[22rem]">
                    <button type="button" onClick={nextIdea} className="btn btn-ghost btn-sm">Suggest {ideas(occasion).includes(message) ? "another message" : "a message"}</button>
                  </div>
                </>
              ) : (
                <div>
                  <div className="mx-auto max-w-[20rem] py-3"><Envelope to={`To ${first}`} set={setLabel} from={myName} className="envelope-in drop-shadow-lg" /></div>
                </div>
              )}
              </div>
              <div className="shrink-0 border-t border-[var(--color-line)] px-5 pt-3 sm:px-6" style={{ paddingBottom: "calc(1rem + env(safe-area-inset-bottom))" }}>
                {error ? <div className="mb-3"><Alert tone="error">{error}</Alert></div> : null}
                {step === "front" ? (
                  <button type="button" onClick={() => go("inside")} className="btn btn-primary btn-lg w-full">Write inside</button>
                ) : step === "inside" ? (
                  <div className="flex gap-2">
                    <button type="button" onClick={() => go("front")} disabled={pending} className="btn btn-ghost btn-lg shrink-0 !px-5">Back</button>
                    <button ref={sendButton} type="button" onClick={send} disabled={pending} className="btn btn-primary btn-lg min-w-0 flex-1 whitespace-nowrap !px-4">
                      {pending ? <><Spinner /> Sending…</> : <><IconSend size={16} /> Send card</>}
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-wrap justify-center gap-2">
                    <button type="button" onClick={save} disabled={saving} className="btn btn-ghost">
                      {saving ? <Spinner size={16} /> : <IconDownload size={16} />} Save picture
                    </button>
                    <button type="button" onClick={close} className="btn btn-primary">Done</button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </Portal>
      ) : null}
    </>
  );
}
