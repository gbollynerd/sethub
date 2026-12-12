"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { confirmDialog } from "@/lib/confirm-dialog";
import { Avatar, Badge } from "@/components/ui";
import { Spinner } from "@/components/forms";
import { IconClose, IconSearch, IconUserPlus } from "@/components/icons";

export interface PanelMember {
  id: string; // set membership id
  name: string;
  avatar: string | null;
  role?: string;
}

interface Candidate { id: string; name: string; avatar: string | null }

const ROLE_LABEL: Record<string, string> = { owner: "Channel owner", moderator: "Moderator" };

/**
 * Who's in a channel.
 *  - Linked to a committee: members come from the committee; this panel points there.
 *  - Private and not linked: channel admins can add and remove people here.
 *  - Public: everyone in the set can read it, so it's just a list.
 */
export function ChannelMembersPanel({
  setId, channelId, channelName, visibility, departmentId, linkedGroup, canManage, membershipId, members,
}: {
  setId: string;
  channelId: string;
  channelName: string;
  visibility: string;
  departmentId: string | null;
  linkedGroup: { id: string; name: string } | null;
  canManage: boolean;
  membershipId: string;
  members: PanelMember[];
}) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const editable = canManage && !linkedGroup && visibility === "private";

  const [adding, setAdding] = useState(false);
  const [candidates, setCandidates] = useState<Candidate[] | null>(null);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const inChannel = useMemo(() => new Set(members.map((m) => m.id)), [members]);

  async function openAdd() {
    setAdding(true);
    setError(null);
    if (candidates) return;
    let allowed: Set<string> | null = null;
    if (departmentId) {
      // A department channel is only visible to that department's members.
      const { data } = await supabase
        .from("department_memberships")
        .select("membership_id")
        .eq("department_id", departmentId)
        .eq("status", "active");
      allowed = new Set((data ?? []).map((r) => r.membership_id as string));
    }
    const { data, error: err } = await supabase
      .from("set_memberships")
      .select("id, profiles!set_memberships_user_id_fkey ( display_name, avatar_url )")
      .eq("set_id", setId)
      .eq("status", "active")
      .limit(5000);
    if (err) { setError(err.message); return; }
    const list = (data ?? [])
      .filter((r) => !allowed || allowed.has(r.id as string))
      .map((r) => {
        const p = (Array.isArray(r.profiles) ? r.profiles[0] : r.profiles) as
          | { display_name: string | null; avatar_url: string | null } | null;
        return { id: r.id as string, name: p?.display_name ?? "Member", avatar: p?.avatar_url ?? null };
      })
      .sort((a, b) => a.name.localeCompare(b.name));
    setCandidates(list);
  }

  async function add(c: Candidate) {
    setBusy(c.id);
    setError(null);
    const { error: err } = await supabase
      .from("channel_members")
      .insert({ channel_id: channelId, membership_id: c.id, role: "member" });
    setBusy(null);
    if (err && !/duplicate/i.test(err.message)) { setError(err.message); return; }
    router.refresh();
  }

  async function remove(m: PanelMember) {
    const self = m.id === membershipId;
    const ok = await confirmDialog({
      title: self ? `Leave #${channelName}?` : `Remove ${m.name} from #${channelName}?`,
      message: self
        ? "You won't see this private channel any more unless someone adds you back."
        : "They won't see this private channel any more. Their past messages stay.",
      confirmLabel: self ? "Leave" : "Remove",
    });
    if (!ok) return;
    setBusy(m.id);
    setError(null);
    const { data, error: err } = await supabase
      .from("channel_members")
      .delete()
      .eq("channel_id", channelId)
      .eq("membership_id", m.id)
      .select("id");
    setBusy(null);
    if (err) { setError(err.message); return; }
    if (!data?.length) { setError("That couldn't be changed. Ask an admin who can edit channels."); return; }
    if (self) router.push(`/s/${setId}/chat`);
    else router.refresh();
  }

  const q = query.trim().toLowerCase();
  const shown = (candidates ?? []).filter((c) => !inChannel.has(c.id) && (!q || c.name.toLowerCase().includes(q)));

  return (
    <div className="space-y-3">
      {linkedGroup ? (
        <div className="rounded-[var(--radius-sm)] border border-[var(--color-line)] bg-[var(--color-surface)] p-3 text-[0.82rem] leading-relaxed">
          <p>
            Members come from <span className="font-semibold">{linkedGroup.name}</span>. Anyone added to the
            committee joins this channel, and anyone who leaves it is taken out.
          </p>
          <Link href={`/s/${setId}/community/groups/${linkedGroup.id}`} className="btn btn-soft btn-sm mt-2.5">
            {canManage ? "Manage committee members" : "View committee"}
          </Link>
        </div>
      ) : visibility !== "private" ? (
        <p className="px-1 text-[0.78rem] text-[var(--color-subtle)]">Everyone in the set can open this channel.</p>
      ) : null}

      {editable ? (
        adding ? (
          <div className="rounded-[var(--radius-sm)] border border-[var(--color-line)] bg-[var(--color-surface)] p-2.5">
            <div className="flex items-center gap-2">
              <label className="relative flex-1">
                <span className="sr-only">Find a member to add</span>
                <IconSearch size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--color-subtle)]" />
                <input
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Find a member"
                  className="field h-9 w-full pl-8 text-sm"
                />
              </label>
              <button type="button" onClick={() => { setAdding(false); setQuery(""); }} className="btn btn-quiet btn-icon" aria-label="Stop adding">
                <IconClose size={14} />
              </button>
            </div>
            <ul className="scroll-slim mt-2 max-h-64 space-y-0.5 overflow-y-auto">
              {candidates === null ? (
                <li className="flex justify-center py-4"><Spinner /></li>
              ) : shown.length ? (
                shown.slice(0, 60).map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      disabled={busy === c.id}
                      onClick={() => add(c)}
                      className="flex w-full items-center gap-2.5 rounded-[var(--radius-sm)] p-2 text-left transition hover:bg-[var(--color-canvas-2)] disabled:opacity-60"
                    >
                      <Avatar name={c.name} src={c.avatar} size={26} />
                      <span className="min-w-0 flex-1 truncate text-sm">{c.name}</span>
                      {busy === c.id ? <Spinner /> : <span className="text-[0.72rem] font-semibold text-[var(--color-brand-dark)]">Add</span>}
                    </button>
                  </li>
                ))
              ) : (
                <li className="px-2 py-3 text-center text-[0.78rem] text-[var(--color-subtle)]">
                  {q ? "No one by that name who isn't already here." : "Everyone is already in this channel."}
                </li>
              )}
            </ul>
            <p className="mt-2 px-1 text-[0.7rem] text-[var(--color-subtle)]">People you add get a notification.</p>
          </div>
        ) : (
          <button type="button" onClick={openAdd} className="btn btn-soft btn-sm w-full">
            <IconUserPlus size={14} /> Add people
          </button>
        )
      ) : null}

      {error ? <p role="alert" className="px-1 text-[0.78rem] text-[var(--color-critical)]">{error}</p> : null}

      <ul className="space-y-0.5">
        {members.map((m) => (
          <li key={m.id} className="group flex items-center gap-1 rounded-[var(--radius-sm)] transition hover:bg-[var(--color-surface)]">
            <Link href={`/s/${setId}/people/${m.id}`} className="flex min-w-0 flex-1 items-center gap-2.5 p-2">
              <Avatar name={m.name} src={m.avatar} size={28} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm">{m.name}{m.id === membershipId ? " (you)" : ""}</span>
                {m.role && ROLE_LABEL[m.role] ? (
                  <span className="block text-[0.68rem] text-[var(--color-subtle)]">{ROLE_LABEL[m.role]}</span>
                ) : null}
              </span>
            </Link>
            {editable || (m.id === membershipId && visibility === "private" && !linkedGroup) ? (
              <button
                type="button"
                onClick={() => remove(m)}
                disabled={busy === m.id}
                className="btn btn-quiet btn-sm mr-1 text-[0.72rem]"
                aria-label={m.id === membershipId ? `Leave #${channelName}` : `Remove ${m.name}`}
              >
                {busy === m.id ? <Spinner /> : m.id === membershipId ? "Leave" : "Remove"}
              </button>
            ) : null}
          </li>
        ))}
      </ul>
      {!members.length ? <Badge>No members yet</Badge> : null}
    </div>
  );
}
