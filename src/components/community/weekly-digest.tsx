"use client";

import { useState } from "react";
import { IconCheck, IconCopy, IconWhatsapp } from "@/components/icons";

/** Ready-to-paste weekly summary for the class WhatsApp group. */
export function WeeklyDigest({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const [open, setOpen] = useState(false);

  const copy = async () => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="card mb-6 p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[var(--color-positive-soft)] text-[var(--color-positive-ink)]">
          <IconWhatsapp size={19} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">This week on SetHub — for the WhatsApp group</p>
          <p className="text-xs text-[var(--color-muted)]">A ready-made round-up that links people back into the app.</p>
        </div>
        <button type="button" onClick={() => setOpen((v) => !v)} className="btn btn-ghost btn-sm">{open ? "Hide" : "Preview"}</button>
      </div>
      {open ? (
        <pre className="mt-3 max-h-72 overflow-auto whitespace-pre-wrap rounded-[var(--radius-sm)] bg-[var(--color-surface-2)] p-3.5 font-sans text-sm leading-relaxed">{text}</pre>
      ) : null}
      <div className="mt-3 flex flex-wrap gap-2">
        <a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer" className="btn btn-soft btn-sm">
          <IconWhatsapp size={14} /> Open in WhatsApp
        </a>
        <button type="button" onClick={copy} className="btn btn-ghost btn-sm">
          {copied ? <><IconCheck size={14} /> Copied</> : <><IconCopy size={14} /> Copy text</>}
        </button>
      </div>
    </div>
  );
}
