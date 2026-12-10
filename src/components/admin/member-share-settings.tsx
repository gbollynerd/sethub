"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Alert, Spinner } from "@/components/forms";
import { IconCheck } from "@/components/icons";
import type { MemberInvites } from "@/lib/set-settings";

interface InviteOption {
  id: string;
  label: string;
  autoApprove: boolean;
}

function Switch({ on, onChange, title, hint }: { on: boolean; onChange: (v: boolean) => void; title: string; hint: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className="flex w-full items-start gap-3 text-left">
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">{title}</span>
        <span className="block text-xs leading-relaxed text-[var(--color-muted)]">{hint}</span>
      </span>
      <span className={`relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition ${on ? "bg-[var(--color-brand)]" : "bg-[var(--color-line-strong)]"}`}>
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "left-[1.375rem]" : "left-0.5"}`} />
      </span>
    </button>
  );
}

/**
 * Admin chooses which invite link ordinary members may share, and whether
 * members see an "invite your classmates" card after signing in.
 */
export function MemberShareSettings({
  setId,
  rawSettings,
  initial,
  invites,
  canEdit,
}: {
  setId: string;
  rawSettings: Record<string, unknown>;
  initial: MemberInvites;
  invites: InviteOption[];
  canEdit: boolean;
}) {
  const router = useRouter();
  const [cfg, setCfg] = useState<MemberInvites>({
    ...initial,
    inviteId: initial.inviteId && invites.some((i) => i.id === initial.inviteId) ? initial.inviteId : invites[0]?.id ?? null,
  });
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const save = (next: MemberInvites) => {
    setCfg(next);
    setSaved(false);
    start(async () => {
      setError(null);
      const { data, error: err } = await createClient()
        .from("sets")
        .update({ settings: { ...rawSettings, memberInvites: next } })
        .eq("id", setId)
        .select("id");
      if (err || !data?.length) {
        setError(err?.message ?? "You need the “Manage set settings” permission to change this.");
        return;
      }
      setSaved(true);
      router.refresh();
    });
  };

  const chosen = invites.find((i) => i.id === cfg.inviteId);

  return (
    <div className="space-y-4">
      {error ? <Alert tone="error">{error}</Alert> : null}
      {!canEdit ? (
        <Alert tone="info">Only someone with the “Manage set settings” permission can change who can share.</Alert>
      ) : null}

      <div className={canEdit ? "" : "pointer-events-none opacity-60"}>
        <Switch
          on={cfg.enabled}
          onChange={(v) => save({ ...cfg, enabled: v })}
          title="Let members share an invite link"
          hint="Every member gets a “Share invite link” button (sidebar, More menu) so they can send it straight to WhatsApp."
        />
      </div>

      {cfg.enabled ? (
        <div className={`space-y-4 rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-surface-2)] p-4 ${canEdit ? "" : "pointer-events-none opacity-60"}`}>
          {invites.length ? (
            <div>
              <label className="field-label" htmlFor="share-invite">Link members share</label>
              <select id="share-invite" className="field" value={cfg.inviteId ?? ""} onChange={(e) => save({ ...cfg, inviteId: e.target.value || null })}>
                {invites.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.label} — {i.autoApprove ? "joins straight in" : "you approve each person"}
                  </option>
                ))}
              </select>
              {chosen ? (
                <p className="mt-1.5 text-xs text-[var(--color-muted)]">
                  {chosen.autoApprove
                    ? "People who use it join immediately. Choose a “needs review” link if you'd rather approve each one."
                    : "People who use it land in Members → Pending for an admin to approve."}
                </p>
              ) : null}
            </div>
          ) : (
            <Alert tone="info">Create an active invite link above first, then choose it here.</Alert>
          )}

          <Switch
            on={cfg.promptOnLogin}
            onChange={(v) => save({ ...cfg, promptOnLogin: v })}
            title="Ask members to invite classmates after they sign in"
            hint="Shows a friendly “Invite your classmates” card once each time someone signs in. They can dismiss it."
          />
        </div>
      ) : null}

      <p className="h-4 text-xs">
        {pending ? <span className="flex items-center gap-1.5 text-[var(--color-muted)]"><Spinner size={12} /> Saving…</span> : null}
        {saved && !pending ? <span className="flex items-center gap-1.5 text-[var(--color-positive-ink)]"><IconCheck size={12} /> Saved</span> : null}
      </p>
    </div>
  );
}
