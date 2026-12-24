"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { confirmDialog } from "@/lib/confirm-dialog";
import { Alert, Spinner } from "@/components/forms";
import { Avatar, Badge } from "@/components/ui";
import { formatDate } from "@/lib/format";
import { PLATFORM_PERMS, holds, permLabel, type PlatformAccess, type PlatformPerm } from "@/lib/platform-perms";

export type TeamMember = {
  user_id: string; display_name: string; email: string; avatar_url: string | null; role: string; permissions: PlatformPerm[];
  added_at: string; added_by: string | null; last_sign_in: string | null; sets_joined: number;
};

export function TeamManager({ team, me, access }: { team: TeamMember[]; me: string; access: PlatformAccess }) {
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  const saved = (text: string) => {
    setAdding(false); setEditing(null); setError(null); setFlash(text);
    router.refresh();
  };
  const remove = async (m: TeamMember) => {
    if (!(await confirmDialog({
      title: `Remove ${m.display_name} from the admin team?`,
      message: "They lose SetHub admin straight away. Their account and any sets they belong to stay as they are.",
      confirmLabel: "Remove admin", tone: "danger",
    }))) return;
    const { error: e } = await createClient().rpc("platform_remove_admin", { p_user: m.user_id });
    if (e) return setError(e.message);
    saved(`${m.display_name} is no longer an admin.`);
  };

  return (
    <div className="mt-6 space-y-4">
      {flash ? <Alert tone="success">{flash}</Alert> : null}
      {error ? <Alert tone="error">{error}</Alert> : null}
      {adding ? (
        <div className="card p-5">
          <h2 className="t-h3 mb-4">Add an admin</h2>
          <AccessForm access={access} onCancel={() => setAdding(false)} onSaved={(email) => saved(`${email} is now a SetHub admin.`)} />
        </div>
      ) : (
        <button type="button" className="btn btn-primary" onClick={() => { setAdding(true); setFlash(null); }}>Add an admin</button>
      )}
      <ul className="space-y-2.5">
        {team.map((m) => {
          const full = m.role === "superadmin";
          const canEdit = m.user_id !== me && (access.full || !full);
          return (
            <li key={m.user_id} className="card p-4 sm:p-5">
              <div className="flex flex-wrap items-start gap-3.5">
                <Avatar name={m.display_name} src={m.avatar_url} size={44} />
                <div className="min-w-0 flex-1 basis-52">
                  <p className="font-display text-[0.95rem] font-semibold">{m.display_name}{m.user_id === me ? " (you)" : ""}</p>
                  <p className="break-all text-sm text-[var(--color-muted)]">{m.email}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {full ? <Badge tone="plum" icon="shield">Full access</Badge> : m.permissions.map((p) => <Badge key={p}>{permLabel(p)}</Badge>)}
                  </div>
                  <p className="mt-2 text-xs text-[var(--color-subtle)]">
                    Added {formatDate(m.added_at)}{m.added_by ? ` by ${m.added_by}` : ""} · {m.last_sign_in ? `last signed in ${formatDate(m.last_sign_in)}` : "hasn't signed in yet"}
                    {m.sets_joined ? ` · also a member of ${m.sets_joined} set${m.sets_joined === 1 ? "" : "s"}` : ""}
                  </p>
                </div>
                {canEdit ? (
                  <div className="flex gap-2">
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing(editing === m.user_id ? null : m.user_id)} aria-expanded={editing === m.user_id}>Change access</button>
                    <button type="button" className="btn btn-quiet btn-sm text-[var(--color-critical-ink)]" onClick={() => void remove(m)}>Remove</button>
                  </div>
                ) : null}
              </div>
              {editing === m.user_id ? (
                <div className="mt-4 border-t border-[var(--color-line)] pt-4">
                  <AccessForm access={access} member={m} onCancel={() => setEditing(null)} onSaved={() => saved(`Saved ${m.display_name}'s access.`)} />
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function AccessForm({ access, member, onSaved, onCancel }: {
  access: PlatformAccess; member?: TeamMember; onSaved: (email: string) => void; onCancel: () => void;
}) {
  const [email, setEmail] = useState(member?.email ?? "");
  const [full, setFull] = useState(member?.role === "superadmin");
  const [perms, setPerms] = useState<PlatformPerm[]>(member?.permissions ?? []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const id = member?.user_id ?? "new";

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!full && !perms.length) return setError("Choose at least one thing they can do.");
    if (full && member?.role !== "superadmin" && !(await confirmDialog({
      title: "Give full access?",
      message: "They can do everything on SetHub, including deleting sets and schools and removing other admins.",
      confirmLabel: "Give full access", tone: "danger",
    }))) return;
    setBusy(true);
    const { error: err } = await createClient().rpc("platform_save_admin", { p_email: email.trim(), p_full: full, p_permissions: full ? [] : perms });
    setBusy(false);
    if (err) return setError(err.message);
    onSaved(email.trim());
  };

  return (
    <form onSubmit={save} className="space-y-4">
      {!member ? (
        <div>
          <label htmlFor="admin-email" className="field-label">Their SetHub email</label>
          <input id="admin-email" type="email" required className="field sm:max-w-md" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" />
          <p className="mt-1.5 text-xs text-[var(--color-subtle)]">They need a SetHub account first. They don&apos;t have to be in a set.</p>
        </div>
      ) : null}
      <fieldset>
        <legend className="field-label">What they can do</legend>
        {access.full ? (
          <label className="mb-2 flex cursor-pointer items-start gap-3 rounded-[var(--radius-sm)] border border-[var(--color-line)] p-3.5">
            <input type="checkbox" className="mt-1 accent-[var(--color-brand)]" checked={full} onChange={(e) => setFull(e.target.checked)} />
            <span><span className="block text-sm font-semibold">Full access</span>
              <span className="block text-xs text-[var(--color-muted)]">Everything below, now and in future.</span></span>
          </label>
        ) : null}
        <div className="grid gap-2 sm:grid-cols-2">
          {PLATFORM_PERMS.map((p) => {
            const mine = holds(access, p.key);
            return (
              <label key={p.key} htmlFor={`${id}-${p.key}`} className={`flex items-start gap-3 rounded-[var(--radius-sm)] border border-[var(--color-line)] p-3.5 ${full || !mine ? "opacity-60" : "cursor-pointer"}`}>
                <input id={`${id}-${p.key}`} type="checkbox" className="mt-1 accent-[var(--color-brand)]" disabled={full || !mine} checked={full || perms.includes(p.key)}
                  onChange={(e) => setPerms((v) => (e.target.checked ? [...v, p.key] : v.filter((x) => x !== p.key)))} />
                <span><span className="block text-sm font-semibold">{p.label}</span>
                  <span className="block text-xs text-[var(--color-muted)]">{p.hint}</span></span>
              </label>
            );
          })}
        </div>
      </fieldset>
      {error ? <Alert tone="error">{error}</Alert> : null}
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>{busy ? <Spinner /> : null} {member ? "Save access" : "Add admin"}</button>
        <button type="button" className="btn btn-quiet btn-sm" onClick={onCancel} disabled={busy}>Cancel</button>
      </div>
    </form>
  );
}
