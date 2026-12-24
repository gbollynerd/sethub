"use client";

import { confirmDialog, promptDialog } from "@/lib/confirm-dialog";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Spinner } from "@/components/forms";

function useAction() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const run = (fn: () => PromiseLike<{ error: { message: string } | null }>, ok: string) =>
    start(async () => {
      setError(null);
      const { error: e } = await fn();
      if (e) return setError(e.message);
      setDone(ok);
      router.refresh();
    });
  return { pending, error, done, run };
}

/**
 * Verify / reject / remove verification. Buttons are type="button" and the
 * note box doesn't submit on Enter, so a stray Enter can never reject a set
 * (that's what happened to the first Mayflower request).
 */
export function VerifyControls({
  setId, setName, verified, hasRequest,
}: { setId: string; setName: string; verified: boolean; hasRequest: boolean }) {
  const [note, setNote] = useState("");
  const { pending, error, done, run } = useAction();
  const supabase = createClient();

  const verify = () =>
    run(() => supabase.rpc("platform_set_verification", { p_set: setId, p_verified: true, p_note: note.trim() || null }), `${setName} is verified.`);

  const unverify = async () => {
    if (note.trim().length < 5) {
      run(async () => ({ error: { message: hasRequest && !verified ? "Tell the owner what's missing (at least 5 characters) before rejecting." : "Add a note saying why (at least 5 characters)." } }), "");
      return;
    }
    const msg = verified
      ? `Remove verification from ${setName}? Dues and fundraising lock again until it's re-verified.`
      : `Reject ${setName}'s verification request? The owner sees your note and can try again.`;
    if (!(await confirmDialog(msg))) return;
    run(() => supabase.rpc("platform_set_verification", { p_set: setId, p_verified: false, p_note: note.trim() }), verified ? "Verification removed." : "Request rejected.");
  };

  if (done) return <p className="text-sm font-medium text-[var(--color-positive-ink)]">{done}</p>;

  return (
    <div className="space-y-2">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <input
          className="field flex-1" maxLength={1000} value={note}
          onChange={(e) => setNote(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }}
          placeholder={verified ? "Reason (required to remove verification)" : "Note to the owner (optional when verifying)"}
          aria-label="Note"
        />
        <div className="flex gap-2">
          {verified ? (
            <button type="button" onClick={unverify} disabled={pending} className="btn btn-ghost btn-sm text-[var(--color-critical-ink)]">
              {pending ? <Spinner /> : "Remove verification"}
            </button>
          ) : (
            <>
              <button type="button" onClick={verify} disabled={pending} className="btn btn-primary btn-sm">
                {pending ? <Spinner /> : "Verify"}
              </button>
              {hasRequest ? (
                <button type="button" onClick={unverify} disabled={pending} className="btn btn-quiet btn-sm text-[var(--color-critical-ink)]">
                  Reject…
                </button>
              ) : null}
            </>
          )}
        </div>
      </div>
      {error ? <p className="text-xs text-[var(--color-critical-ink)]" role="alert">{error}</p> : null}
    </div>
  );
}

export function ReportControls({ reportId, isClaim, setId }: { reportId: string; isClaim: boolean; setId: string }) {
  const [note, setNote] = useState("");
  const [membershipId, setMembershipId] = useState("");
  const [reason, setReason] = useState("");
  const { pending, error, done, run } = useAction();
  const supabase = createClient();

  if (done) return <p className="text-sm font-medium text-[var(--color-positive-ink)]">{done}</p>;

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <input
          className="field flex-1" maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }}
          placeholder="What you did (kept on record)" aria-label="Resolution note"
        />
        <div className="flex gap-2">
          <button type="button" disabled={pending} className="btn btn-ghost btn-sm"
            onClick={() => run(() => supabase.rpc("resolve_set_report", { p_report: reportId, p_status: "dismissed", p_note: note.trim() || null }), "Dismissed.")}>
            Dismiss
          </button>
          <button type="button" disabled={pending} className="btn btn-primary btn-sm"
            onClick={() => run(() => supabase.rpc("resolve_set_report", { p_report: reportId, p_status: "resolved", p_note: note.trim() || null }), "Resolved.")}>
            Mark resolved
          </button>
        </div>
      </div>
      {isClaim ? (
        <details>
          <summary className="cursor-pointer text-sm font-medium text-[var(--color-brand-dark)]">Hand this set to someone else</summary>
          <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
            <input className="field" value={membershipId} onChange={(e) => setMembershipId(e.target.value.trim())} placeholder="New owner's membership ID" aria-label="New owner's membership ID" />
            <input className="field" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason (kept on record)" aria-label="Reason" />
            <button type="button" disabled={pending} className="btn btn-primary btn-sm"
              onClick={async () => {
                if (!/^[0-9a-f-]{36}$/i.test(membershipId)) return run(async () => ({ error: { message: "Paste the new owner's membership ID (from their profile URL)." } }), "");
                if (reason.trim().length < 5) return run(async () => ({ error: { message: "Record why the set is moving." } }), "");
                if (!(await confirmDialog("Transfer ownership of this set? The current owner loses the Owner role."))) return;
                run(() => supabase.rpc("platform_transfer_set", { p_set: setId, p_to_membership: membershipId, p_reason: reason.trim() }), "Ownership transferred.");
              }}>
              Transfer
            </button>
          </div>
          <p className="mt-1.5 text-xs text-[var(--color-subtle)]">They must have joined the set. Their membership ID is the last part of their profile URL.</p>
        </details>
      ) : null}
      {error ? <p className="text-xs text-[var(--color-critical-ink)]" role="alert">{error}</p> : null}
    </div>
  );
}

const JOIN: Array<[string, string]> = [["open", "Anyone can join"], ["request", "An admin approves each person"], ["invite_only", "Invite link only"], ["closed", "Not taking new members"]];

/** The basics of a set that its own settings page can't change, or that SetHub often fixes. */
export function EditSetForm({ setId, name, year, joinPolicy, discoverable }: { setId: string; name: string; year: number; joinPolicy: string; discoverable: boolean }) {
  const [v, setV] = useState({ name, year: String(year || ""), join: joinPolicy, seen: discoverable });
  const { pending, error, done, run } = useAction();
  const id = `edit-${setId}`;
  return (
    <details>
      <summary className="cursor-pointer text-sm font-medium text-[var(--color-brand-dark)]">Edit details</summary>
      <form className="mt-3 space-y-3" onSubmit={(e) => {
        e.preventDefault();
        run(() => createClient().rpc("platform_update_set", { p_set: setId, p_name: v.name, p_year: Number(v.year), p_join_policy: v.join, p_discoverable: v.seen }), "Saved.");
      }}>
        <div className="grid gap-3 sm:grid-cols-[1fr_8rem_1fr]">
          <div><label className="field-label" htmlFor={`${id}-n`}>Name</label>
            <input id={`${id}-n`} className="field" required minLength={2} maxLength={80} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></div>
          <div><label className="field-label" htmlFor={`${id}-y`}>Year</label>
            <input id={`${id}-y`} type="number" className="field" required min={1960} max={2100} value={v.year} onChange={(e) => setV({ ...v, year: e.target.value })} /></div>
          <div><label className="field-label" htmlFor={`${id}-j`}>Joining</label>
            <select id={`${id}-j`} className="field" value={v.join} onChange={(e) => setV({ ...v, join: e.target.value })}>
              {JOIN.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select></div>
        </div>
        <label className="flex items-center gap-2.5 text-sm"><input type="checkbox" className="accent-[var(--color-brand)]" checked={v.seen} onChange={(e) => setV({ ...v, seen: e.target.checked })} /> Show it when people search for their set</label>
        <div className="flex items-center gap-3">
          <button type="submit" className="btn btn-primary btn-sm" disabled={pending}>{pending ? "Saving…" : "Save details"}</button>
          {done && !pending ? <span className="text-sm font-medium text-[var(--color-positive-ink)]" role="status">{done}</span> : null}
        </div>
        {error ? <p className="text-xs text-[var(--color-critical-ink)]" role="alert">{error}</p> : null}
      </form>
    </details>
  );
}

type SetMember = { membership_id: string; display_name: string; email: string | null; is_owner: boolean };

/**
 * On every set card: hand the set to another member, or delete it.
 * Members load only when the panel opens.
 */
export function SetAdminTools({ setId, setName, canTransfer, canDelete }: { setId: string; setName: string; canTransfer: boolean; canDelete: boolean }) {
  const [email, setEmail] = useState("");
  const [members, setMembers] = useState<SetMember[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [to, setTo] = useState("");
  const [reason, setReason] = useState("");
  const transfer = useAction();
  const remove = useAction();
  const supabase = createClient();

  const load = async () => {
    if (members || !canTransfer) return;
    const { data, error } = await supabase.rpc("platform_set_members", { p_set: setId });
    if (error) return setLoadError(error.message);
    setMembers((data ?? []) as SetMember[]);
  };

  if (remove.done) return <p className="text-sm font-medium text-[var(--color-positive-ink)]">{remove.done}</p>;
  const candidates = (members ?? []).filter((m) => !m.is_owner);
  const owner = (members ?? []).find((m) => m.is_owner);

  return (
    <details onToggle={(e) => { if ((e.currentTarget as HTMLDetailsElement).open) void load(); }}>
      <summary className="cursor-pointer text-sm font-medium text-[var(--color-brand-dark)]">Ownership &amp; deletion</summary>
      <div className="mt-3 space-y-4">
        {canTransfer ? <div className="rounded-[var(--radius-md)] border border-[var(--color-line)] p-3">
          <p className="text-sm font-semibold">Transfer ownership</p>
          {loadError ? <p className="mt-1 text-xs text-[var(--color-critical-ink)]" role="alert">{loadError}</p> : null}
          {!members && !loadError ? <p className="mt-1 text-xs text-[var(--color-subtle)]"><Spinner /> Loading members…</p> : null}
          {members ? (
            transfer.done ? (
              <p className="mt-1 text-sm font-medium text-[var(--color-positive-ink)]">{transfer.done}</p>
            ) : candidates.length ? (
              <>
                <p className="mt-0.5 text-xs text-[var(--color-muted)]">
                  Current owner: {owner ? `${owner.display_name}${owner.email ? ` · ${owner.email}` : ""}` : "—"}
                </p>
                <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
                  <select className="field" value={to} onChange={(e) => setTo(e.target.value)} aria-label="New owner">
                    <option value="">Choose the new owner…</option>
                    {candidates.map((m) => (
                      <option key={m.membership_id} value={m.membership_id}>
                        {m.display_name}{m.email ? ` · ${m.email}` : ""}
                      </option>
                    ))}
                  </select>
                  <input className="field" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }}
                    placeholder="Reason (kept on record)" aria-label="Reason for the transfer" />
                  <button type="button" disabled={transfer.pending} className="btn btn-primary btn-sm"
                    onClick={async () => {
                      if (!to) return transfer.run(async () => ({ error: { message: "Choose the new owner." } }), "");
                      if (reason.trim().length < 5) return transfer.run(async () => ({ error: { message: "Record why the set is moving (at least 5 characters)." } }), "");
                      const name = candidates.find((m) => m.membership_id === to)?.display_name ?? "this member";
                      if (!(await confirmDialog({
                        title: `Make ${name} the owner of ${setName}?`,
                        message: "The current owner loses the Owner role but stays a member. Both are kept on record.",
                        confirmLabel: "Transfer ownership", tone: "default",
                      }))) return;
                      transfer.run(() => supabase.rpc("platform_transfer_set", { p_set: setId, p_to_membership: to, p_reason: reason.trim() }), `Ownership moved to ${name}.`);
                    }}>
                    Transfer
                  </button>
                </div>
              </>
            ) : (
              <p className="mt-1 text-xs text-[var(--color-muted)]">No other active members to hand the set to yet.</p>
            )
          ) : null}
          {transfer.error ? <p className="mt-1.5 text-xs text-[var(--color-critical-ink)]" role="alert">{transfer.error}</p> : null}
          {!transfer.done ? (
            <form className="mt-3 border-t border-[var(--color-line)] pt-3" onSubmit={async (e) => {
              e.preventDefault();
              if (!(await confirmDialog({
                title: `Make ${email.trim()} the owner of ${setName}?`,
                message: "They're added to the set if they aren't in it. Any current owner loses the Owner role but stays a member.",
                confirmLabel: "Make them the owner", tone: "default",
              }))) return;
              transfer.run(() => supabase.rpc("platform_give_set", { p_set: setId, p_email: email.trim(), p_reason: reason.trim() || "Owner chosen by SetHub" }), `${email.trim()} now owns this set.`);
            }}>
              <label className="field-label" htmlFor={`give-${setId}`}>Or choose someone by email</label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input id={`give-${setId}`} type="email" required className="field flex-1" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Their SetHub account email" autoComplete="off" />
                <button type="submit" disabled={transfer.pending} className="btn btn-ghost btn-sm">Make owner</button>
              </div>
            </form>
          ) : null}
        </div> : null}

        {canDelete ? <div className="rounded-[var(--radius-md)] border border-[color-mix(in_srgb,var(--color-critical-ink)_25%,transparent)] p-3">
          <p className="text-sm font-semibold text-[var(--color-critical-ink)]">Delete set</p>
          <p className="mt-0.5 text-xs text-[var(--color-muted)]">
            Removes the set and everything in it for every member. Members keep their accounts. This can&apos;t be undone.
          </p>
          <DeleteSetButton setId={setId} setName={setName} action={remove} />
        </div> : null}
      </div>
    </details>
  );
}

function DeleteSetButton({ setId, setName, action, label = "Delete set…" }: {
  setId: string; setName: string; action: ReturnType<typeof useAction>; label?: string;
}) {
  const supabase = createClient();
  return (
    <>
      <button type="button" disabled={action.pending} className="btn btn-danger-solid btn-sm mt-2"
        onClick={async () => {
          const reason = await promptDialog({
            title: `Delete ${setName}?`,
            message: "Everything in this set is removed for every member: channels, posts, photos, events, elections, dues and payment records. This can't be undone.",
            label: "Reason (kept on record, and the owner is told)",
            placeholder: "Duplicate of the main set, requested by the owner",
            minLength: 5,
            confirmLabel: "Delete set for good",
            tone: "danger",
          });
          if (reason === null) return;
          action.run(() => supabase.rpc("platform_delete_set", { p_set: setId, p_reason: reason.trim() }), `${setName} was deleted.`);
        }}>
        {action.pending ? "Deleting…" : label}
      </button>
      {action.error ? <p className="mt-1.5 text-xs text-[var(--color-critical-ink)]" role="alert">{action.error}</p> : null}
    </>
  );
}

/** On a deletion request: delete the set, or decline with a note for the owner. */
export function DeletionRequestControls({ requestId, setId, setName }: { requestId: string; setId: string; setName: string }) {
  const del = useAction();
  const decline = useAction();
  const supabase = createClient();
  if (del.done || decline.done) return <p className="text-sm font-medium text-[var(--color-positive-ink)]">{del.done ?? decline.done}</p>;
  return (
    <div className="flex flex-wrap items-start gap-2">
      <div><DeleteSetButton setId={setId} setName={setName} action={del} label="Delete the set…" /></div>
      <div>
        <button type="button" disabled={decline.pending} className="btn btn-ghost btn-sm mt-2"
          onClick={async () => {
            const note = await promptDialog({
              title: "Decline this request?",
              message: "The set stays. The owner sees your note.",
              label: "Note for the owner",
              placeholder: "Members still use this set; hand it over instead",
              minLength: 5,
              confirmLabel: "Decline request",
              tone: "default",
            });
            if (note === null) return;
            decline.run(() => supabase.rpc("platform_decline_set_deletion", { p_request: requestId, p_note: note.trim() }), "Declined. The owner has been told.");
          }}>
          Decline
        </button>
        {decline.error ? <p className="mt-1.5 text-xs text-[var(--color-critical-ink)]" role="alert">{decline.error}</p> : null}
      </div>
    </div>
  );
}
