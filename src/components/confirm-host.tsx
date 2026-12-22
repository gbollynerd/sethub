"use client";

import { CharCount } from "@/components/char-count";
import { LIMITS } from "@/lib/text-limits";
import { useEffect, useState } from "react";
import { registerDialogHost, type DialogRequest } from "@/lib/confirm-dialog";
import { useDialog } from "@/lib/use-dialog";

/** Renders the dialogs requested through confirmDialog / promptDialog. Mounted once, in the root layout. */
export function ConfirmHost() {
  const [req, setReq] = useState<DialogRequest | null>(null);
  const [text, setText] = useState("");

  useEffect(() => {
    registerDialogHost((r) => {
      setText(r.kind === "prompt" ? r.options.defaultValue ?? "" : "");
      setReq(r);
    });
    return () => registerDialogHost(null);
  }, []);

  const close = (ok: boolean) => {
    if (!req) return;
    if (req.kind === "confirm") req.resolve(ok);
    else req.resolve(ok ? text.trim() : null);
    setReq(null);
  };

  const ref = useDialog<HTMLDivElement>(Boolean(req), () => close(false));
  if (!req) return null;

  const o = req.options;
  const danger = o.tone === "danger";
  const min = req.kind === "prompt" ? (req.options.minLength ?? 0) : 0;
  const tooShort = req.kind === "prompt" && text.trim().length < min;

  return (
    <div className="fixed inset-0 z-[120] flex items-end justify-center text-[var(--color-ink)] sm:items-center sm:p-4">
      <button type="button" tabIndex={-1} aria-label="Cancel" onClick={() => close(false)} className="absolute inset-0 bg-[rgba(27,27,47,0.45)] backdrop-blur-[2px]" />
      <div
        ref={ref}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        aria-describedby={o.message ? "confirm-message" : undefined}
        className="animate-rise relative w-full max-w-md rounded-t-[var(--radius-xl,26px)] bg-[var(--color-surface)] p-6 shadow-2xl sm:rounded-[var(--radius-xl,26px)]"
      >
        <h2 id="confirm-title" className="font-display text-lg font-semibold leading-snug">{o.title ?? "Are you sure?"}</h2>
        {o.message ? (
          <p id="confirm-message" className="mt-2 whitespace-pre-line text-sm leading-relaxed text-[var(--color-ink-2)]">{o.message}</p>
        ) : null}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!tooShort) close(true);
          }}
        >
          {req.kind === "prompt" ? (
            <div className="mt-4">
              {req.options.label ? <label className="field-label" htmlFor="confirm-input">{req.options.label}</label> : null}
              {req.options.multiline ? (
                <textarea id="confirm-input" className="field" rows={3} maxLength={LIMITS.report} value={text} placeholder={req.options.placeholder}
                  aria-label={req.options.label ? undefined : o.title} onChange={(e) => setText(e.target.value)} />
              ) : (
                <input id="confirm-input" className="field" maxLength={LIMITS.short} value={text} placeholder={req.options.placeholder}
                  aria-label={req.options.label ? undefined : o.title} onChange={(e) => setText(e.target.value)} />
              )}
              {req.options.multiline ? <CharCount length={text.length} max={LIMITS.report} /> : null}
              {min > 0 ? <p className="mt-1 text-xs text-[var(--color-subtle)]">At least {min} characters.</p> : null}
            </div>
          ) : null}
          <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" className="btn btn-ghost" onClick={() => close(false)}>{o.cancelLabel ?? "Cancel"}</button>
            <button type="submit" disabled={tooShort} className={`btn ${danger ? "btn-danger-solid" : "btn-primary"}`}>
              {o.confirmLabel ?? (danger ? "Yes, continue" : "Confirm")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
