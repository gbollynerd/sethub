"use client";

/**
 * In-app replacements for window.confirm / window.prompt. Call
 * `await confirmDialog("Delete this poll?")` anywhere in client code; the
 * <ConfirmHost /> mounted in the root layout shows the dialog and resolves
 * true/false (or the typed text / null for promptDialog).
 */

export type ConfirmOptions = {
  title?: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** "danger" paints the confirm button red. Guessed from the wording when omitted. */
  tone?: "danger" | "default";
};

export type PromptOptions = ConfirmOptions & {
  label?: string;
  placeholder?: string;
  defaultValue?: string;
  /** Minimum characters before the confirm button works (0 = optional). */
  minLength?: number;
  multiline?: boolean;
};

export type DialogRequest =
  | { kind: "confirm"; options: ConfirmOptions; resolve: (ok: boolean) => void }
  | { kind: "prompt"; options: PromptOptions; resolve: (text: string | null) => void };

type Listener = (req: DialogRequest) => void;
let listener: Listener | null = null;

export function registerDialogHost(fn: Listener | null) {
  listener = fn;
}

const DANGER = /\b(delete|remove|revoke|reject|withdraw|cancel this|discard|leave|suspend|transfer|can'?t be undone|cannot be undone|permanently)\b/i;

/** Splits "Title? Rest of the explanation." into a title and a message. */
function split(text: string): { title: string; message?: string } {
  const m = text.match(/^(.{4,160}?[?.!])\s+([\s\S]+)$/);
  return m ? { title: m[1], message: m[2] } : { title: text };
}

export function confirmDialog(textOrOptions: string | ConfirmOptions): Promise<boolean> {
  const options: ConfirmOptions = typeof textOrOptions === "string" ? split(textOrOptions) : textOrOptions;
  const tone = options.tone ?? (DANGER.test(`${options.title ?? ""} ${options.confirmLabel ?? ""}`) ? "danger" : "default");
  return new Promise((resolve) => {
    // Without a host (shouldn't happen), fall back to the browser so nothing is skipped.
    if (!listener) return resolve(window.confirm([options.title, options.message].filter(Boolean).join("\n\n")));
    listener({ kind: "confirm", options: { ...options, tone }, resolve });
  });
}

export function promptDialog(textOrOptions: string | PromptOptions): Promise<string | null> {
  const options: PromptOptions = typeof textOrOptions === "string" ? { title: textOrOptions } : textOrOptions;
  return new Promise((resolve) => {
    if (!listener) return resolve(window.prompt(options.title ?? ""));
    listener({ kind: "prompt", options, resolve });
  });
}
