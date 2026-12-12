"use client";

import { confirmDialog } from "@/lib/confirm-dialog";
import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Alert, Spinner } from "@/components/forms";
import { Avatar, Badge, PersonLink } from "@/components/ui";
import {
  IconCheck, IconClose, IconCopy, IconEdit, IconEye, IconEyeOff, IconPlus, IconTrash, IconUserPlus,
} from "@/components/icons";
import { ReorderList } from "@/components/reorder-list";
import { termYears } from "@/lib/set-settings";

export interface ExcoTerm {
  id: string;
  name: string;
  starts_on: string;
  ends_on: string | null;
  is_current: boolean;
  is_hidden: boolean;
}

export interface ExcoHolder {
  appointmentId: string;
  termId: string;
  positionId: string;
  position: string;
  rank: number;
  /** Null for officers recorded by name who never joined SetHub. */
  membershipId: string | null;
  name: string;
  avatar: string | null;
  status: string;
}

interface Position {
  id: string;
  name: string;
  seats: number;
  /** Role whose permissions holders of this position receive. */
  roleId: string | null;
  /** Someone has held it before — archive rather than delete. */
  everHeld: boolean;
}

interface RoleOption { id: string; name: string }
interface MemberOption { id: string; name: string; avatar: string | null }

const THIS_YEAR = new Date().getFullYear();
const MIN_YEAR = 1900;
const MAX_YEAR = THIS_YEAR + 10;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function yearOf(date: string | null) {
  return date ? date.slice(0, 4) : "";
}
/** Swap the year on an existing date, keeping its month/day. */
function withYear(year: string, existing: string | null, fallbackMonthDay: string) {
  return `${year}-${existing ? existing.slice(5, 10) : fallbackMonthDay}`;
}
function checkYears(start: string, end: string): string | null {
  const s = Number(start);
  if (!/^\d{4}$/.test(start) || s < MIN_YEAR || s > MAX_YEAR) return `Enter the year they took office (${MIN_YEAR}–${MAX_YEAR}).`;
  if (end) {
    const e = Number(end);
    if (!/^\d{4}$/.test(end) || e < MIN_YEAR || e > MAX_YEAR) return `Enter a valid year they left office, or leave it blank.`;
    if (e < s) return "The term can't end before it starts.";
  }
  return null;
}
function friendly(message: string) {
  if (/exco_terms_set_id_name_key|duplicate key.*name/i.test(message)) return "Another term already has that name.";
  if (/duplicate/i.test(message)) return "That person already holds this position in this term.";
  if (/row-level security/i.test(message)) return "You don't have permission to do that.";
  return message;
}

function YearInput({ value, onChange, label, placeholder }: { value: string; onChange: (v: string) => void; label: string; placeholder?: string }) {
  return (
    <div>
      <label className="field-label">{label}</label>
      <input
        className="field" inputMode="numeric" pattern="\d{4}" maxLength={4} value={value} placeholder={placeholder}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 4))}
      />
    </div>
  );
}

/**
 * Admin controls for the EXCO page:
 *  - Administrations: show/hide history from members, add past or current
 *    terms, edit a term's name and the years it was in office, hide a single
 *    term, make a term current.
 *  - Positions: reorder (drag or arrows), edit, retire; appoint holders for any
 *    term — existing members, an email invite (current term), or, for past
 *    terms, just a name for officers who never joined SetHub.
 */
export function ExcoManager({
  setId,
  terms,
  historyVisible,
  positions: initialPositions,
  holders,
  members,
  roles,
  myMembershipId,
  isOwner,
  canManageTerms,
  canAssign,
}: {
  setId: string;
  terms: ExcoTerm[];
  historyVisible: boolean;
  positions: Position[];
  holders: ExcoHolder[];
  members: MemberOption[];
  roles: RoleOption[];
  myMembershipId: string;
  isOwner: boolean;
  canManageTerms: boolean;
  canAssign: boolean;
}) {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const current = terms.find((t) => t.is_current) ?? null;

  // ── Administrations ────────────────────────────────────────────────────
  const [showNewTerm, setShowNewTerm] = useState(false);
  const [newTerm, setNewTerm] = useState({ name: "", start: "", end: "", makeCurrent: !current });
  const [editTerm, setEditTerm] = useState<{ id: string; name: string; start: string; end: string } | null>(null);

  // ── Positions / holders ────────────────────────────────────────────────
  const [positions, setPositions] = useState(initialPositions);
  useEffect(() => setPositions(initialPositions), [initialPositions]);
  const [termId, setTermId] = useState<string>(current?.id ?? terms[0]?.id ?? "");
  useEffect(() => {
    if (!terms.some((t) => t.id === termId)) setTermId(current?.id ?? terms[0]?.id ?? "");
  }, [terms, termId, current]);
  const selectedTerm = terms.find((t) => t.id === termId) ?? null;
  const isPastTerm = Boolean(selectedTerm && !selectedTerm.is_current);

  const [posName, setPosName] = useState("");
  const [posSeats, setPosSeats] = useState("1");
  const [showNewPosition, setShowNewPosition] = useState(false);
  const [editFor, setEditFor] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editSeats, setEditSeats] = useState("1");
  const [editRole, setEditRole] = useState("");

  const [openFor, setOpenFor] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [holderName, setHolderName] = useState("");
  const [lastInvite, setLastInvite] = useState<{ label: string; url: string; code: string | null } | null>(null);
  const [copied, setCopied] = useState(false);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return members
      .filter((m) => m.name.toLowerCase().includes(q))
      // Only the owner may appoint themselves (it can grant the position's role).
      .filter((m) => isOwner || m.id !== myMembershipId)
      .slice(0, 6);
  }, [members, query, isOwner, myMembershipId]);

  const run = (fn: () => Promise<string | null | void>, ok?: string) =>
    start(async () => {
      setError(null);
      setNotice(null);
      const err = await fn();
      if (err) {
        setError(friendly(err));
        return;
      }
      if (ok) setNotice(ok);
      router.refresh();
    });

  // ── Administration actions ─────────────────────────────────────────────
  const toggleHistory = (visible: boolean) =>
    run(async () => {
      const { error: e } = await supabase.rpc("set_exco_history_visible", { p_set: setId, p_visible: visible });
      return e?.message;
    }, visible ? "Previous administrations are visible to members." : "Previous administrations are now hidden from members.");

  const createTerm = () =>
    run(async () => {
      const name = newTerm.name.trim();
      if (!name) return "Give the administration a name, e.g. “2016 – 2018 Executive”.";
      if (name.length > 80) return "Keep the name under 80 characters.";
      const bad = checkYears(newTerm.start, newTerm.end);
      if (bad) return bad;
      const { data, error: e } = await supabase
        .from("exco_terms")
        .insert({
          set_id: setId,
          name,
          starts_on: `${newTerm.start}-01-01`,
          ends_on: newTerm.end ? `${newTerm.end}-12-31` : null,
          is_current: false,
        })
        .select("id")
        .single();
      if (e || !data) return e?.message ?? "Could not create the term.";
      if (newTerm.makeCurrent) {
        const { error: e2 } = await supabase.rpc("set_current_exco_term", { p_term_id: data.id });
        if (e2) return e2.message;
      }
      setTermId(data.id);
      setNewTerm({ name: "", start: "", end: "", makeCurrent: false });
      setShowNewTerm(false);
    }, "Administration added.");

  const saveTerm = () =>
    run(async () => {
      if (!editTerm) return;
      const t = terms.find((x) => x.id === editTerm.id);
      if (!t) return;
      const name = editTerm.name.trim();
      if (!name) return "Give the administration a name.";
      if (name.length > 80) return "Keep the name under 80 characters.";
      const bad = checkYears(editTerm.start, editTerm.end);
      if (bad) return bad;
      const { error: e } = await supabase
        .from("exco_terms")
        .update({
          name,
          starts_on: withYear(editTerm.start, t.starts_on, "01-01"),
          ends_on: editTerm.end ? withYear(editTerm.end, t.ends_on, "12-31") : null,
        })
        .eq("id", t.id);
      if (e) return e.message;
      setEditTerm(null);
    }, "Administration updated.");

  const makeCurrent = async (t: ExcoTerm) => {
    if (!(await confirmDialog(`Make “${t.name}” the current administration? Officers of the current term lose the permissions linked to their positions, and ${t.name}'s officers gain theirs.`))) return;
    run(async () => {
      const { error: e } = await supabase.rpc("set_current_exco_term", { p_term_id: t.id });
      return e?.message;
    }, `${t.name} is now the current administration.`);
  };

  const toggleTermHidden = (t: ExcoTerm) =>
    run(async () => {
      const { error: e } = await supabase.from("exco_terms").update({ is_hidden: !t.is_hidden }).eq("id", t.id);
      return e?.message;
    }, t.is_hidden ? `${t.name} is visible again.` : `${t.name} is hidden from members.`);

  const deleteTerm = async (t: ExcoTerm) => {
    const count = holders.filter((h) => h.termId === t.id).length;
    if (t.is_current) {
      setError("Make another administration current before deleting this one.");
      return;
    }
    if (!(await confirmDialog(`Delete “${t.name}”${count ? ` and its ${count} recorded officer${count === 1 ? "" : "s"}` : ""}? This can't be undone. To keep the record but stop members seeing it, hide it instead.`))) return;
    run(async () => {
      if (count) {
        const { error: e1 } = await supabase.from("exco_appointments").delete().eq("term_id", t.id);
        if (e1) return e1.message;
      }
      const { error: e } = await supabase.from("exco_terms").delete().eq("id", t.id);
      return e?.message;
    }, "Administration deleted.");
  };

  // ── Position actions ───────────────────────────────────────────────────
  const addPosition = () =>
    run(async () => {
      const name = posName.trim();
      const seats = Number(posSeats);
      if (!name) return "Give the position a name.";
      if (name.length > 60) return "Keep the position name under 60 characters.";
      if (!Number.isInteger(seats) || seats < 1 || seats > 20) return "Seats must be a whole number from 1 to 20.";
      if (positions.some((p) => p.name.toLowerCase() === name.toLowerCase())) return "There's already a position with that name.";
      const { error: e } = await supabase.from("exco_positions").insert({
        set_id: setId,
        name,
        seats,
        rank: (positions.length + 1) * 10,
      });
      if (e) return e.message;
      setPosName("");
      setPosSeats("1");
      setShowNewPosition(false);
    }, "Position added.");

  const startEdit = (p: Position) => {
    setEditFor(p.id);
    setEditName(p.name);
    setEditSeats(String(p.seats));
    setEditRole(p.roleId ?? "");
    setOpenFor(null);
  };

  const savePosition = (positionId: string) =>
    run(async () => {
      const name = editName.trim();
      const seats = Number(editSeats);
      if (!name) return "Give the position a name.";
      if (name.length > 60) return "Keep the position name under 60 characters.";
      if (!Number.isInteger(seats) || seats < 1 || seats > 20) return "Seats must be a whole number from 1 to 20.";
      if (positions.some((p) => p.id !== positionId && p.name.toLowerCase() === name.toLowerCase())) return "There's already a position with that name.";
      const { error: e } = await supabase
        .from("exco_positions")
        .update({ name, seats, default_role_id: editRole || null })
        .eq("id", positionId);
      if (e) return e.message;
      setEditFor(null);
    }, "Position saved.");

  const deletePosition = async (p: Position) => {
    const msg = p.everHeld
      ? `Retire "${p.name}"? It has been held before, so it will be archived — past administrations keep their record, but nobody can be appointed to it again. Current holders lose the post.`
      : `Delete the "${p.name}" position? This can't be undone.`;
    if (!(await confirmDialog(msg))) return;
    run(async () => {
      if (p.everHeld) {
        const now = new Date().toISOString();
        if (current) {
          const { error: e1 } = await supabase
            .from("exco_appointments")
            .update({ status: "removed", removed_at: now, removal_reason: "Position retired" })
            .eq("position_id", p.id)
            .eq("term_id", current.id)
            .neq("status", "removed");
          if (e1) return e1.message;
        }
        const { error: e2 } = await supabase.from("exco_positions").update({ archived_at: now }).eq("id", p.id);
        return e2?.message;
      }
      const { error: e } = await supabase.from("exco_positions").delete().eq("id", p.id);
      return e?.message;
    }, p.everHeld ? "Position retired." : "Position deleted.");
  };

  // ── Holder actions ─────────────────────────────────────────────────────
  const closePicker = () => {
    setOpenFor(null);
    setQuery("");
    setInviteEmail("");
    setHolderName("");
  };

  const assignExisting = (positionId: string, membershipId: string) =>
    run(async () => {
      if (!selectedTerm) return "Pick an administration first.";
      const { error: e } = await supabase.from("exco_appointments").insert({
        term_id: selectedTerm.id,
        position_id: positionId,
        membership_id: membershipId,
        status: selectedTerm.is_current ? "accepted" : "completed",
      });
      if (e) return e.message;
      closePicker();
    }, "Appointed.");

  const addByName = (positionId: string) =>
    run(async () => {
      if (!selectedTerm) return "Pick an administration first.";
      const name = holderName.trim().replace(/\s+/g, " ");
      if (name.length < 2) return "Enter the officer's full name.";
      if (name.length > 120) return "Keep the name under 120 characters.";
      const { error: e } = await supabase.from("exco_appointments").insert({
        term_id: selectedTerm.id,
        position_id: positionId,
        holder_name: name,
        status: "completed",
      });
      if (e) return e.message;
      closePicker();
    }, "Officer recorded.");

  const inviteNew = (positionId: string) =>
    run(async () => {
      if (!current) return "Create the current administration first.";
      const email = inviteEmail.trim().toLowerCase();
      if (!EMAIL.test(email)) return "Enter a valid email address.";
      const { data, error: e } = await supabase.rpc("invite_to_exco", {
        p_term_id: current.id,
        p_position_id: positionId,
        p_email: email,
        p_label: null,
      });
      if (e || !data) return e?.message ?? "Could not create the invite.";
      const result = data as { token: string; code: string | null };
      setLastInvite({
        label: positions.find((p) => p.id === positionId)?.name ?? "position",
        url: `${window.location.origin}/invite/${result.token}`,
        code: result.code,
      });
      closePicker();
    });

  const removeHolder = async (h: ExcoHolder) => {
    const past = !terms.find((t) => t.id === h.termId)?.is_current;
    if (!(await confirmDialog(past ? `Remove ${h.name} from the ${h.position} record for this administration?` : `Remove ${h.name} from ${h.position}? They lose any permissions that come with it.`))) return;
    run(async () => {
      // Past records are corrections — delete. Current office is a removal — keep the history.
      const { error: e } = past
        ? await supabase.from("exco_appointments").delete().eq("id", h.appointmentId)
        : await supabase
            .from("exco_appointments")
            .update({ status: "removed", removed_at: new Date().toISOString() })
            .eq("id", h.appointmentId);
      return e?.message;
    }, "Removed.");
  };

  const copyInvite = async () => {
    if (!lastInvite) return;
    try {
      await navigator.clipboard.writeText(lastInvite.url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("Couldn't copy — select the link and copy it manually.");
    }
  };

  if (!canManageTerms && !canAssign) return null;

  const pastTerms = terms.filter((t) => !t.is_current);

  return (
    <div className="mt-6 space-y-5">
      {error ? <Alert tone="error">{error}</Alert> : null}
      {notice && !error ? <Alert tone="success">{notice}</Alert> : null}

      {lastInvite ? (
        <div className="rounded-[var(--radius-lg)] border border-[var(--color-brand)]/30 bg-[var(--color-brand-soft)] p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">Invite created for {lastInvite.label}</p>
              <p className="mt-1 text-xs text-[var(--color-muted)]">
                They&apos;ll be appointed automatically once they sign up with this link.
              </p>
              <code className="mt-2 block truncate rounded-[var(--radius-xs)] bg-[var(--color-surface)] px-3 py-2 text-xs">
                {lastInvite.url}
              </code>
              {lastInvite.code ? (
                <p className="mt-1.5 text-xs text-[var(--color-muted)]">
                  Or the code <strong className="font-mono tracking-wider">{lastInvite.code}</strong>
                </p>
              ) : null}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button type="button" onClick={copyInvite} className="btn btn-ghost btn-sm">
                {copied ? <><IconCheck size={14} /> Copied</> : <><IconCopy size={14} /> Copy</>}
              </button>
              <button type="button" onClick={() => setLastInvite(null)} className="btn btn-quiet btn-icon" aria-label="Dismiss">
                <IconClose size={14} />
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {canManageTerms ? (
        <section className="rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-surface-2)] p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold">Administrations</p>
              <p className="text-xs text-[var(--color-muted)]">Each term of office, and when it ran.</p>
            </div>
            <button type="button" onClick={() => setShowNewTerm((v) => !v)} className="btn btn-ghost btn-sm">
              <IconPlus size={14} /> Add administration
            </button>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-surface)] p-3.5">
            <div className="min-w-0">
              <p className="text-sm font-medium">Show previous administrations to members</p>
              <p className="text-xs text-[var(--color-muted)]">
                {historyVisible
                  ? "Members can see past EXCO and who held each office. Hide individual terms below."
                  : "Members only see the current EXCO. You and other EXCO managers still see the history."}
              </p>
            </div>
            <button
              type="button" role="switch" aria-checked={historyVisible} disabled={pending}
              onClick={() => toggleHistory(!historyVisible)}
              className="flex items-center gap-2.5 text-sm font-medium disabled:opacity-60"
            >
              <span className={`relative h-6 w-11 shrink-0 rounded-full transition ${historyVisible ? "bg-[var(--color-brand)]" : "bg-[var(--color-line-strong)]"}`}>
                <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${historyVisible ? "left-[1.375rem]" : "left-0.5"}`} />
              </span>
              {historyVisible ? "Shown" : "Hidden"}
            </button>
          </div>

          {showNewTerm ? (
            <div className="mt-4 rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-surface)] p-3.5">
              <div className="grid gap-3 sm:grid-cols-[1fr_7rem_7rem]">
                <div>
                  <label className="field-label">Name</label>
                  <input
                    className="field" value={newTerm.name} maxLength={80}
                    onChange={(e) => setNewTerm((v) => ({ ...v, name: e.target.value }))}
                    placeholder="2016 – 2018 Executive"
                  />
                </div>
                <YearInput label="Took office" value={newTerm.start} placeholder={String(THIS_YEAR)} onChange={(v) => setNewTerm((x) => ({ ...x, start: v }))} />
                <YearInput label="Left office" value={newTerm.end} placeholder="Optional" onChange={(v) => setNewTerm((x) => ({ ...x, end: v }))} />
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox" checked={newTerm.makeCurrent}
                    onChange={(e) => setNewTerm((v) => ({ ...v, makeCurrent: e.target.checked }))}
                  />
                  This is the administration in office now
                </label>
                <div className="flex gap-2">
                  <button type="button" onClick={() => setShowNewTerm(false)} className="btn btn-ghost btn-sm">Cancel</button>
                  <button type="button" onClick={createTerm} disabled={pending} className="btn btn-primary btn-sm">
                    {pending ? <Spinner /> : "Add"}
                  </button>
                </div>
              </div>
            </div>
          ) : null}

          {terms.length ? (
            <ul className="mt-4 space-y-2">
              {terms.map((t) => (
                <li key={t.id} className="rounded-[var(--radius-sm)] border border-[var(--color-line)] bg-[var(--color-surface)] p-3">
                  {editTerm?.id === t.id ? (
                    <div className="grid gap-3 sm:grid-cols-[1fr_7rem_7rem_auto] sm:items-end">
                      <div>
                        <label className="field-label">Name</label>
                        <input className="field" value={editTerm.name} maxLength={80} onChange={(e) => setEditTerm({ ...editTerm, name: e.target.value })} />
                      </div>
                      <YearInput label="Took office" value={editTerm.start} onChange={(v) => setEditTerm({ ...editTerm, start: v })} />
                      <YearInput label="Left office" value={editTerm.end} placeholder={t.is_current ? "In office" : "Optional"} onChange={(v) => setEditTerm({ ...editTerm, end: v })} />
                      <div className="flex gap-2">
                        <button type="button" onClick={() => setEditTerm(null)} className="btn btn-ghost btn-sm">Cancel</button>
                        <button type="button" onClick={saveTerm} disabled={pending} className="btn btn-primary btn-sm">{pending ? <Spinner /> : "Save"}</button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{t.name}</p>
                        <p className="text-xs text-[var(--color-muted)]">
                          {termYears(t.starts_on, t.ends_on, t.is_current)} · {holders.filter((h) => h.termId === t.id).length} officer(s)
                        </p>
                      </div>
                      {t.is_current ? <Badge tone="brand">Current</Badge> : null}
                      {!t.is_current && (t.is_hidden || !historyVisible) ? (
                        <Badge><IconEyeOff size={12} /> Hidden</Badge>
                      ) : null}
                      <div className="flex items-center gap-1">
                        {!t.is_current ? (
                          <>
                            <button type="button" onClick={() => makeCurrent(t)} disabled={pending} className="btn btn-quiet btn-sm">Make current</button>
                            <button
                              type="button" onClick={() => toggleTermHidden(t)} disabled={pending}
                              className="btn btn-quiet btn-icon"
                              aria-label={t.is_hidden ? `Show ${t.name} to members` : `Hide ${t.name} from members`}
                              title={t.is_hidden ? "Show to members" : "Hide from members"}
                            >
                              {t.is_hidden ? <IconEyeOff size={15} /> : <IconEye size={15} />}
                            </button>
                          </>
                        ) : null}
                        <button
                          type="button" className="btn btn-quiet btn-icon" aria-label={`Edit ${t.name}`} title="Edit name and years"
                          onClick={() => setEditTerm({ id: t.id, name: t.name, start: yearOf(t.starts_on), end: yearOf(t.ends_on) })}
                        >
                          <IconEdit size={15} />
                        </button>
                        {!t.is_current ? (
                          <button type="button" onClick={() => deleteTerm(t)} disabled={pending} className="btn btn-quiet btn-icon text-[var(--color-critical-ink)]" aria-label={`Delete ${t.name}`} title="Delete">
                            <IconTrash size={15} />
                          </button>
                        ) : null}
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-sm text-[var(--color-muted)]">No administrations yet. Add the one in office now, then any you want on record.</p>
          )}
        </section>
      ) : null}

      {canAssign ? (
        <section className="rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-surface-2)] p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold">Positions &amp; officers</p>
              <p className="text-xs text-[var(--color-muted)]">Drag or use the arrows to set the order positions appear in.</p>
            </div>
            <button type="button" onClick={() => setShowNewPosition((v) => !v)} className="btn btn-ghost btn-sm">
              <IconPlus size={14} /> New position
            </button>
          </div>

          {showNewPosition ? (
            <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_6rem_auto] sm:items-end">
              <div>
                <label className="field-label">Position</label>
                <input className="field" value={posName} maxLength={60} onChange={(e) => setPosName(e.target.value)} placeholder="Financial Secretary" />
              </div>
              <div>
                <label className="field-label">Seats</label>
                <input className="field" type="number" min={1} max={20} step={1} value={posSeats} onChange={(e) => setPosSeats(e.target.value)} />
              </div>
              <button type="button" onClick={addPosition} disabled={pending} className="btn btn-primary btn-sm">
                {pending ? <Spinner /> : "Add"}
              </button>
            </div>
          ) : null}

          {terms.length > 0 ? (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <label htmlFor="exco-term" className="text-sm text-[var(--color-muted)]">Officers for</label>
              <select
                id="exco-term" className="field !w-auto min-w-[14rem]" value={termId}
                onChange={(e) => { setTermId(e.target.value); closePicker(); setEditFor(null); }}
              >
                {current ? <option value={current.id}>{current.name} (current)</option> : null}
                {pastTerms.map((t) => (
                  <option key={t.id} value={t.id}>{t.name} · {termYears(t.starts_on, t.ends_on)}</option>
                ))}
              </select>
            </div>
          ) : (
            <p className="mt-3 text-xs text-[var(--color-subtle)]">Add an administration before appointing anyone.</p>
          )}

          <div className="mt-4">
            <ReorderList
              items={positions}
              getId={(p) => p.id}
              label="position"
              disabled={pending}
              onReorder={async (ids, next) => {
                setPositions(next);
                const { error: e } = await supabase.rpc("reorder_items", { p_kind: "exco_position", p_ids: ids });
                if (e) return friendly(e.message);
                router.refresh();
                return null;
              }}
              renderItem={(p, controls) => {
                const holdersForPos = holders.filter((h) => h.positionId === p.id && h.termId === termId);
                const vacant = Boolean(selectedTerm) && (isPastTerm || holdersForPos.length < p.seats);
                return (
                  <div className="rounded-[var(--radius-sm)] border border-[var(--color-line)] bg-[var(--color-surface)] p-3">
                    <div className="flex flex-wrap items-start gap-2">
                      {controls}
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium">{p.name}</p>
                        <p className="text-[0.7rem] text-[var(--color-subtle)]">
                          {p.seats} {p.seats === 1 ? "seat" : "seats"} · permissions from{" "}
                          {roles.find((r) => r.id === p.roleId)?.name ?? "no role (office only)"}
                        </p>
                        {holdersForPos.length ? (
                          <ul className="mt-1.5 space-y-1">
                            {holdersForPos.map((h) => (
                              <li key={h.appointmentId} className="flex items-center gap-2 text-xs text-[var(--color-muted)]">
                                {h.membershipId ? (
                                  <>
                                    <Avatar name={h.name} src={h.avatar} size={18} href={`/s/${setId}/people/${h.membershipId}`} />
                                    <PersonLink href={`/s/${setId}/people/${h.membershipId}`}>{h.name}</PersonLink>
                                  </>
                                ) : (
                                  <>
                                    <Avatar name={h.name} src={null} size={18} />
                                    <span>{h.name}</span>
                                    <span className="text-[var(--color-subtle)]">(not on SetHub)</span>
                                  </>
                                )}
                                {h.status !== "accepted" && h.status !== "completed" ? <Badge tone="caution">{h.status}</Badge> : null}
                                <button
                                  type="button" onClick={() => removeHolder(h)} disabled={pending}
                                  className="btn btn-quiet btn-icon h-7 w-7 p-0 text-[var(--color-critical-ink)]" aria-label={`Remove ${h.name}`} title={`Remove ${h.name}`}
                                >
                                  <IconClose size={14} />
                                </button>
                              </li>
                            ))}
                          </ul>
                        ) : null}
                      </div>
                      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                        {vacant ? (
                          <button
                            type="button"
                            onClick={() => { setOpenFor(openFor === p.id ? null : p.id); setEditFor(null); }}
                            className="btn btn-soft btn-sm"
                          >
                            <IconUserPlus size={14} /> {isPastTerm ? "Add officer" : "Appoint"}
                          </button>
                        ) : null}
                        <button
                          type="button" onClick={() => (editFor === p.id ? setEditFor(null) : startEdit(p))}
                          className="btn btn-quiet btn-icon" aria-label={`Edit ${p.name}`} title="Edit position"
                        >
                          <IconEdit size={15} />
                        </button>
                        <button
                          type="button" onClick={() => deletePosition(p)} disabled={pending}
                          className="btn btn-quiet btn-icon text-[var(--color-critical-ink)]"
                          aria-label={`Delete ${p.name}`} title={p.everHeld ? "Retire position" : "Delete position"}
                        >
                          <IconTrash size={15} />
                        </button>
                      </div>
                    </div>

                    {editFor === p.id ? (
                      <div className="mt-3 grid gap-3 border-t border-[var(--color-line)] pt-3 sm:grid-cols-[1fr_6rem_1fr_auto] sm:items-end">
                        <div>
                          <label className="field-label">Name</label>
                          <input className="field" value={editName} maxLength={60} onChange={(e) => setEditName(e.target.value)} />
                        </div>
                        <div>
                          <label className="field-label">Seats</label>
                          <input className="field" type="number" min={1} max={20} step={1} value={editSeats} onChange={(e) => setEditSeats(e.target.value)} />
                        </div>
                        <div>
                          <label className="field-label">Grants permissions of</label>
                          <select className="field" value={editRole} onChange={(e) => setEditRole(e.target.value)}>
                            <option value="">No role — office only</option>
                            {roles.map((r) => (
                              <option key={r.id} value={r.id}>{r.name}</option>
                            ))}
                          </select>
                        </div>
                        <div className="flex gap-2">
                          <button type="button" onClick={() => setEditFor(null)} className="btn btn-ghost btn-sm">Cancel</button>
                          <button type="button" onClick={() => savePosition(p.id)} disabled={pending} className="btn btn-primary btn-sm">
                            {pending ? <Spinner /> : "Save"}
                          </button>
                        </div>
                      </div>
                    ) : null}

                    {openFor === p.id ? (
                      <div className="mt-3 space-y-3 border-t border-[var(--color-line)] pt-3">
                        <div>
                          <label className="field-label">Search members</label>
                          <input
                            className="field" value={query} onChange={(e) => setQuery(e.target.value)}
                            placeholder="Start typing a name…" autoFocus
                          />
                          {matches.length ? (
                            <ul className="mt-2 space-y-1">
                              {matches.map((m) => (
                                <li key={m.id}>
                                  <button
                                    type="button" onClick={() => assignExisting(p.id, m.id)} disabled={pending}
                                    className="flex w-full items-center gap-2.5 rounded-[var(--radius-sm)] px-2 py-1.5 text-left text-sm transition hover:bg-[var(--color-surface-2)]"
                                  >
                                    <Avatar name={m.name} src={m.avatar} size={22} />
                                    {m.name}
                                  </button>
                                </li>
                              ))}
                            </ul>
                          ) : query.trim() ? (
                            <p className="mt-2 text-xs text-[var(--color-subtle)]">No members match that search.</p>
                          ) : null}
                          {!isOwner ? (
                            <p className="mt-1.5 text-xs text-[var(--color-subtle)]">Only the set owner can appoint themselves.</p>
                          ) : null}
                        </div>

                        {isPastTerm ? (
                          <div>
                            <label className="field-label">Or record someone who isn&apos;t on SetHub</label>
                            <div className="flex gap-2">
                              <input
                                className="field" value={holderName} maxLength={120}
                                onChange={(e) => setHolderName(e.target.value)} placeholder="Full name"
                              />
                              <button type="button" onClick={() => addByName(p.id)} disabled={pending} className="btn btn-ghost btn-sm shrink-0">
                                {pending ? <Spinner /> : "Add"}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div>
                            <label className="field-label">Or invite someone who hasn&apos;t joined yet</label>
                            <div className="flex gap-2">
                              <input
                                className="field" type="email" value={inviteEmail} autoComplete="off"
                                onChange={(e) => setInviteEmail(e.target.value)} placeholder="name@example.com"
                              />
                              <button type="button" onClick={() => inviteNew(p.id)} disabled={pending} className="btn btn-ghost btn-sm shrink-0">
                                {pending ? <Spinner /> : "Invite"}
                              </button>
                            </div>
                            <p className="mt-1.5 text-xs text-[var(--color-subtle)]">They&apos;ll be appointed the moment they accept the invite.</p>
                          </div>
                        )}

                        <button type="button" onClick={closePicker} className="btn btn-quiet btn-sm">Cancel</button>
                      </div>
                    ) : null}
                  </div>
                );
              }}
            />
          </div>
        </section>
      ) : null}
    </div>
  );
}
