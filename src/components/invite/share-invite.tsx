"use client";

import { useDialog } from "@/lib/use-dialog";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { IconCheck, IconClose, IconCopy, IconUserPlus, IconWhatsapp } from "@/components/icons";
import { Portal, useModal } from "@/components/portal";

export interface ShareInviteData {
  token: string;
  code: string | null;
  auto_approve: boolean;
  prompt_on_login: boolean;
}

function useInviteUrl(token: string) {
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);
  return `${origin}/invite/${token}`;
}

/** The share sheet: link, copy, WhatsApp, and the phone's own share menu. */
export function ShareInviteSheet({
  invite,
  setLabel,
  onClose,
  headline = "Invite your classmates",
  intro = "Send this link to classmates who aren't on SetHub yet.",
}: {
  invite: ShareInviteData;
  setLabel: string;
  onClose: () => void;
  headline?: string;
  intro?: string;
}) {
  const url = useInviteUrl(invite.token);
  const dialogRef = useDialog(true, onClose);
  const [copied, setCopied] = useState(false);
  useModal(true, onClose);
  const message = `Join our ${setLabel} community on SetHub — class directory, events, dues and birthdays in one place.\n\n${url}${invite.code ? `\n\nOr enter the code ${invite.code} after signing up.` : ""}`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard can be blocked */
    }
  };
  const nativeShare = async () => {
    try {
      await navigator.share({ title: `Join ${setLabel} on SetHub`, text: message });
    } catch {
      /* cancelled */
    }
  };
  const canNativeShare = typeof navigator !== "undefined" && "share" in navigator;

  return (
    <Portal>
<div ref={dialogRef} className="text-[var(--color-ink)] fixed inset-0 z-[85] flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={headline}>
      <button tabIndex={-1} aria-label="Close" onClick={onClose} className="absolute inset-0 bg-[var(--color-ink)]/45 backdrop-blur-sm" />
      <div
        className="sheet-up relative w-full max-w-md rounded-t-[1.6rem] bg-[var(--color-canvas)] p-5 shadow-2xl sm:rounded-[var(--radius-xl)] sm:p-6"
        style={{ paddingBottom: "calc(1.25rem + env(safe-area-inset-bottom))" }}
      >
        <button onClick={onClose} className="btn btn-quiet btn-icon absolute right-3 top-3" aria-label="Close">
          <IconClose size={17} />
        </button>
        <span className="grid h-12 w-12 place-items-center rounded-full bg-[var(--color-brand-soft)] text-[var(--color-brand-dark)]">
          <IconUserPlus size={22} />
        </span>
        <h2 className="t-h3 mt-3 pr-8">{headline}</h2>
        <p className="mt-1 text-sm text-[var(--color-muted)]">{intro}</p>

        <a
          href={`https://wa.me/?text=${encodeURIComponent(message)}`}
          target="_blank"
          rel="noreferrer"
          className="btn mt-5 w-full bg-[#25D366] text-[#073b26] hover:bg-[#1ebe5b]"
        >
          <IconWhatsapp size={17} /> Share on WhatsApp
        </a>

        <div className="mt-3 flex items-center gap-2">
          <code className="min-w-0 flex-1 truncate rounded-[var(--radius-sm)] border border-[var(--color-line)] bg-[var(--color-surface)] px-3 py-2.5 text-xs">{url}</code>
          <button type="button" onClick={copy} className="btn btn-ghost btn-sm shrink-0">
            {copied ? <><IconCheck size={14} /> Copied</> : <><IconCopy size={14} /> Copy</>}
          </button>
        </div>
        {canNativeShare ? (
          <button type="button" onClick={nativeShare} className="btn btn-quiet btn-sm mt-2 w-full">More ways to share…</button>
        ) : null}
        {invite.code ? (
          <p className="mt-3 text-center text-xs text-[var(--color-muted)]">
            Reading it out? The code is <strong className="font-mono tracking-wider text-[var(--color-ink)]">{invite.code}</strong>
          </p>
        ) : null}
        {!invite.auto_approve ? (
          <p className="mt-2 text-center text-[0.7rem] text-[var(--color-subtle)]">An admin approves new members before they get in.</p>
        ) : null}
      </div>
    </div>
</Portal>
  );
}

/** Button that opens the share sheet (used in the sidebar card and More menu). */
export function ShareInviteButton({
  invite,
  setLabel,
  className = "",
  children,
}: {
  invite: ShareInviteData;
  setLabel: string;
  className?: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={className}>
        {children}
      </button>
      {open ? <ShareInviteSheet invite={invite} setLabel={setLabel} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

/**
 * Shown once after each sign-in when the set's admins switch it on. "Each
 * sign-in" is keyed on the session's last_sign_in_at, so signing out and back
 * in brings it back; refreshing doesn't.
 */
export function InvitePrompt({
  setId,
  invite,
  setLabel,
  signInKey,
  seenKey,
}: {
  setId: string;
  invite: ShareInviteData;
  setLabel: string;
  signInKey: string;
  /** The sign-in this prompt was last shown for, stored on the membership. */
  seenKey: string | null;
}) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!invite.prompt_on_login || !signInKey || seenKey === signInKey) return;
    const t = setTimeout(() => {
      setOpen(true);
      // Shown once per sign-in: record it as soon as it appears, on the server,
      // so moving to another page (or declining cookies) doesn't bring it back.
      // Supabase requests only send once awaited or then-ed.
      createClient().rpc("mark_invite_prompt_seen", { p_set: setId, p_key: signInKey }).then(() => undefined, () => undefined);
    }, 1500);
    return () => clearTimeout(t);
  }, [invite.prompt_on_login, signInKey, seenKey, setId]);

  const close = () => setOpen(false);

  if (!open) return null;
  return (
    <ShareInviteSheet
      invite={invite}
      setLabel={setLabel}
      onClose={close}
      headline="Invite your classmates"
      intro={`Share this link with anyone from ${setLabel} who isn't on SetHub yet.`}
    />
  );
}
