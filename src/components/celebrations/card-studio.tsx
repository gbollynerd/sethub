"use client";

import { useDialog } from "@/lib/use-dialog";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Alert, Spinner } from "@/components/forms";
import { confirmDialog } from "@/lib/confirm-dialog";
import { IconCheck, IconClose, IconDownload, IconHeart, IconSend } from "@/components/icons";
import { GreetingCard } from "@/components/celebrations/greeting-card";
import { CARD_DESIGNS, OCCASIONS, SUGGESTED, designFor, occasionFor } from "@/lib/card-designs";
import { Portal } from "@/components/portal";

/**
 * Longest card message. Chosen to fit every place a card appears without
 * being cut: about 5 lines on a phone-width card on the profile wall (no
 * "Read more"), 6 lines on the downloadable picture, and the notification.
 */
export const CARD_MESSAGE_MAX = 200;
/** Line breaks eat lines on the card, so cap them too. */
const CARD_MAX_LINES = 6;

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number) {
  const lines: string[] = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const word of para.split(/\s+/)) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && line) {
        lines.push(line);
        line = word;
      } else line = test;
    }
    lines.push(line);
  }
  return lines;
}

/** Renders the card as a 1080×1350 PNG (Instagram/WhatsApp-status friendly). */
export async function downloadCardArtwork(opts: {
  design: string;
  occasion: string;
  message: string;
  to: string;
  from: string;
  setLabel: string;
}) {
  const d = designFor(opts.design);
  const o = occasionFor(opts.occasion);
  const W = 1080;
  const H = 1350;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d")!;
  await document.fonts?.ready;
  const display = getComputedStyle(document.body).getPropertyValue("--font-display").trim() || "sans-serif";
  const body = getComputedStyle(document.body).fontFamily || "sans-serif";

  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, d.stops[0]);
  g.addColorStop(1, d.stops[1]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // confetti dots
  ctx.globalAlpha = 0.35;
  for (let i = 0; i < 60; i++) {
    ctx.fillStyle = i % 3 ? d.accent : "#ffffff";
    const x = (i * 197) % W;
    const y = (i * 331) % H;
    ctx.beginPath();
    ctx.arc(x, y, 6 + (i % 5) * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  ctx.font = `220px ${body}`;
  ctx.textAlign = "center";
  ctx.fillText(d.motif, W / 2, 330);

  ctx.fillStyle = d.accent;
  ctx.font = `700 46px ${display}`;
  ctx.fillText(o.headline.toUpperCase(), W / 2, 470);

  ctx.fillStyle = d.ink;
  ctx.font = `700 92px ${display}`;
  ctx.fillText(opts.to.split(" ")[0], W / 2, 590);

  // Fit the message between the name and the footer: shrink the type a
  // little rather than cut words off.
  let size = 44;
  let lines: string[] = [];
  for (; size >= 32; size -= 4) {
    ctx.font = `${size}px ${body}`;
    lines = wrap(ctx, opts.message, W - 200);
    if (lines.length <= 7) break;
  }
  lines = lines.slice(0, 8);
  const lh = Math.round(size * 1.4);
  lines.forEach((l, i) => ctx.fillText(l, W / 2, 720 + i * lh));

  ctx.font = `600 40px ${body}`;
  ctx.fillText(`— ${opts.from}`, W / 2, 720 + lines.length * lh + 60);

  ctx.globalAlpha = 0.75;
  ctx.font = `30px ${body}`;
  ctx.fillText(`${opts.setLabel} · SetHub`, W / 2, H - 70);
  ctx.globalAlpha = 1;

  const url = c.toDataURL("image/png");
  const a = document.createElement("a");
  a.href = url;
  a.download = `${o.label.replace(/\s+/g, "-").toLowerCase()}-card-${opts.to.split(" ")[0].toLowerCase()}.png`;
  a.click();
}

export function CardStudio({
  setId,
  recipientMembershipId,
  myMembershipId,
  recipientName,
  myName,
  setLabel,
  defaultOccasion = "birthday",
  buttonLabel,
}: {
  setId: string;
  recipientMembershipId: string;
  myMembershipId: string;
  recipientName: string;
  myName: string;
  setLabel: string;
  defaultOccasion?: string;
  buttonLabel?: string;
}) {
  const router = useRouter();
  const first = recipientName.split(" ")[0];
  const [open, setOpen] = useState(false);
  const dialogRef = useDialog(open, () => setOpen(false));
  const [occasion, setOccasion] = useState(defaultOccasion);
  const [design, setDesign] = useState<string>(occasionFor(defaultOccasion).design);
  const [message, setMessage] = useState((SUGGESTED[defaultOccasion]?.[0] ?? "").replace("{first}", first));
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [pending, start] = useTransition();

  const pickOccasion = (k: string) => {
    setOccasion(k);
    setDesign(occasionFor(k).design);
    setMessage((SUGGESTED[k]?.[0] ?? "").replace("{first}", first));
  };

  /** Keep within the character and line limits, even when pasting. */
  const changeMessage = (v: string) => {
    const lines = v.split("\n");
    const capped = lines.length > CARD_MAX_LINES ? lines.slice(0, CARD_MAX_LINES).join("\n") : v;
    setMessage(capped.slice(0, CARD_MESSAGE_MAX));
  };
  const count = message.length;
  const left = CARD_MESSAGE_MAX - count;

  const send = async () => {
    setError(null);
    if (!message.trim()) {
      setError("Write a message first.");
      return;
    }
    if (message.length > CARD_MESSAGE_MAX) {
      setError(`Keep the message to ${CARD_MESSAGE_MAX} characters.`);
      return;
    }
    const ok = await confirmDialog({
      title: `Send this card to ${first}?`,
      message: `${first} will get a notification and the card goes on their profile. You can take it back later from their profile.`,
      confirmLabel: "Send card",
      cancelLabel: "Keep editing",
      tone: "default",
    });
    if (!ok) return;
    start(async () => {
      const supabase = createClient();
      const { error: err } = await supabase.from("greeting_cards").insert({
        set_id: setId,
        recipient_membership_id: recipientMembershipId,
        sender_membership_id: myMembershipId,
        occasion,
        design,
        message: message.trim(),
      });
      if (err) {
        setError(err.message);
        return;
      }
      setSent(true);
      router.refresh();
    });
  };

  return (
    <>
      <button type="button" onClick={() => { setOpen(true); setSent(false); }} className="btn btn-primary btn-sm">
        <IconHeart size={15} /> {buttonLabel ?? "Send a card"}
      </button>

      {open ? (
        <Portal>
<div ref={dialogRef} className="text-[var(--color-ink)] fixed inset-0 z-[80] flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label="Card studio">
          <button tabIndex={-1} aria-label="Close" onClick={() => setOpen(false)} className="absolute inset-0 bg-[var(--color-scrim)] backdrop-blur-sm" />
          <div
            className="sheet-up relative max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-t-[1.6rem] bg-[var(--color-canvas)] p-5 shadow-2xl sm:rounded-[var(--radius-xl)] sm:p-6"
            style={{ paddingBottom: "calc(1.25rem + env(safe-area-inset-bottom))" }}
          >
            <button onClick={() => setOpen(false)} className="btn btn-quiet btn-icon absolute right-3 top-3" aria-label="Close">
              <IconClose size={17} />
            </button>
            <p className="t-eyebrow">Card studio</p>
            <h2 className="t-h3 mt-1">A card for {recipientName}</h2>

            {sent ? (
              <div className="mt-5 space-y-4 text-center">
                <div className="flex flex-col items-center gap-2" role="status">
                  <span className="grid h-12 w-12 place-items-center rounded-full bg-[var(--color-positive-fill)] text-white">
                    <IconCheck size={22} />
                  </span>
                  <p className="font-display text-lg font-semibold">Card sent</p>
                  <p className="text-sm text-[var(--color-muted)]">{first} has been notified and it&apos;s on their profile.</p>
                </div>
                <GreetingCard design={design} occasion={occasion} message={message} from={myName} to={recipientName} />
                <div className="flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => downloadCardArtwork({ design, occasion, message, to: recipientName, from: myName, setLabel })}
                    className="btn btn-ghost btn-sm"
                  >
                    <IconDownload size={15} /> Download artwork
                  </button>
                  <button type="button" onClick={() => setOpen(false)} className="btn btn-primary btn-sm">Done</button>
                </div>
              </div>
            ) : (
              <div className="mt-4 grid gap-5 md:grid-cols-[1fr_1fr]">
                <div className="space-y-4">
                  {error ? <Alert tone="error">{error}</Alert> : null}
                  <div>
                    <p className="field-label">Occasion</p>
                    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Occasion">
                      {OCCASIONS.map((o) => (
                        <button
                          key={o.key} type="button" onClick={() => pickOccasion(o.key)}
                          aria-pressed={occasion === o.key}
                          className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${occasion === o.key ? "border-transparent bg-[var(--color-inverse)] text-[var(--color-on-inverse)]" : "border-[var(--color-line)] bg-[var(--color-surface)]"}`}
                        >
                          {o.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="field-label">Design</p>
                    <div className="grid grid-cols-4 gap-2">
                      {CARD_DESIGNS.map((d) => (
                        <button
                          key={d.key} type="button" onClick={() => setDesign(d.key)}
                          aria-label={d.name} aria-pressed={design === d.key}
                          className={`grid aspect-square place-items-center rounded-[var(--radius-sm)] text-xl ring-offset-2 transition ${design === d.key ? "ring-2 ring-[var(--color-brand)]" : ""}`}
                          style={{ background: d.css }}
                        >
                          {d.motif}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className="field-label" htmlFor="card-msg">Your message</label>
                    <textarea
                      id="card-msg" className="field" rows={4} maxLength={CARD_MESSAGE_MAX}
                      value={message} onChange={(e) => changeMessage(e.target.value)}
                      aria-describedby="card-msg-count"
                    />
                    <p
                      id="card-msg-count"
                      aria-live="polite"
                      className={`mt-1 text-right text-xs tabular ${
                        left <= 0 ? "font-semibold text-[var(--color-critical-ink)]" : left <= 20 ? "font-medium text-[var(--color-caution-ink)]" : "text-[var(--color-subtle)]"
                      }`}
                    >
                      {count}/{CARD_MESSAGE_MAX}{left <= 0 ? " · that's the limit" : ""}
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {(SUGGESTED[occasion] ?? []).map((t, i) => (
                        <button key={i} type="button" onClick={() => changeMessage(t.replace("{first}", first))} className="chip text-[0.68rem]">
                          Idea {i + 1}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="space-y-3">
                  <p className="field-label">Preview</p>
                  <GreetingCard design={design} occasion={occasion} message={message || "…"} from={myName} to={recipientName} />
                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={send} disabled={pending} className="btn btn-primary flex-1">
                      {pending ? <><Spinner /> Sending…</> : <><IconSend size={15} /> Send card</>}
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadCardArtwork({ design, occasion, message, to: recipientName, from: myName, setLabel })}
                      className="btn btn-ghost"
                      aria-label="Download artwork"
                      title="Download as an image to share on WhatsApp"
                    >
                      <IconDownload size={16} />
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
</Portal>
      ) : null}
    </>
  );
}
