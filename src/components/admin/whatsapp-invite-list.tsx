"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { IconCheck, IconWhatsapp } from "@/components/icons";

interface ActiveInvite {
  id: string;
  token: string;
  code: string | null;
  label: string | null;
}

/** Normalise a pasted phone number to the digits wa.me expects (234…). */
function toWaNumber(raw: string, defaultCountry = "234") {
  let d = raw.replace(/[^\d+]/g, "");
  if (d.startsWith("+")) return d.slice(1);
  if (d.startsWith("00")) return d.slice(2);
  if (d.startsWith("0")) return defaultCountry + d.slice(1); // 0803… → 234803…
  return d;
}

/**
 * Turning a WhatsApp group into SetHub members, one personal message at a time.
 * Paste numbers (optionally "Name, number") copied from the group's member
 * list; each row opens WhatsApp with a personal invite already written.
 * Personal DMs convert far better than one link dropped in a busy group.
 */
export function WhatsappInviteList({ setId, setName }: { setId: string; setName: string }) {
  const supabase = useMemo(() => createClient(), []);
  const [invites, setInvites] = useState<ActiveInvite[]>([]);
  const [inviteId, setInviteId] = useState("");
  const [raw, setRaw] = useState("");
  const [sent, setSent] = useState<Set<string>>(new Set());

  useEffect(() => {
    supabase
      .from("invites")
      .select("id, token, code, label, expires_at, revoked_at, max_uses, use_count")
      .eq("set_id", setId)
      .is("department_id", null)
      .is("revoked_at", null)
      .order("created_at", { ascending: false })
      .then(({ data }) => {
        const live = (data ?? []).filter(
          (i) =>
            (!i.expires_at || new Date(i.expires_at) > new Date()) &&
            (!i.max_uses || i.use_count < i.max_uses),
        ) as ActiveInvite[];
        setInvites(live);
        if (live[0]) setInviteId(live[0].id);
      });
  }, [supabase, setId]);

  const invite = invites.find((i) => i.id === inviteId) ?? null;
  const origin = typeof window === "undefined" ? "" : window.location.origin;

  const people = useMemo(
    () =>
      raw
        .split(/\n+/)
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => {
          const m = line.match(/^(.*?)[,;\t-]*\s*(\+?[\d\s()-]{7,})$/);
          const name = (m ? m[1] : "").replace(/[,;\t-]+$/, "").trim();
          const number = toWaNumber(m ? m[2] : line);
          return { key: line, name, number };
        })
        .filter((p) => p.number.length >= 10),
    [raw],
  );

  const message = (name: string) =>
    `Hi${name ? ` ${name.split(" ")[0]}` : ""}! Our ${setName} community is now on SetHub — dues, events, elections and the class directory in one place.\n\nJoin here: ${origin}/invite/${invite?.token ?? ""}${
      invite?.code ? `\n(or use the code ${invite.code})` : ""
    }`;

  if (!invites.length) {
    return (
      <p className="text-sm text-[var(--color-muted)]">
        Create an active invite link above first — ideally with auto-approve on and no expiry — then come back here.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-[1fr_16rem]">
        <div>
          <label className="field-label" htmlFor="wa-numbers">Phone numbers from your WhatsApp group</label>
          <textarea
            id="wa-numbers"
            className="field font-mono text-sm"
            rows={5}
            value={raw}
            onChange={(e) => setRaw(e.target.value)}
            placeholder={"John Doe, 0803 123 4567\nJane Doe, +44 7700 900123\n08051234567"}
          />
          <p className="mt-1.5 text-xs text-[var(--color-subtle)]">
            One per line. Local numbers starting with 0 are treated as Nigerian (+234).
          </p>
        </div>
        <div>
          <label className="field-label" htmlFor="wa-invite">Invite link to send</label>
          <select id="wa-invite" className="field" value={inviteId} onChange={(e) => setInviteId(e.target.value)}>
            {invites.map((i) => (
              <option key={i.id} value={i.id}>
                {i.label ?? i.code ?? "Invite link"}
              </option>
            ))}
          </select>
        </div>
      </div>

      {people.length ? (
        <div>
          <p className="mb-2 text-sm font-medium">
            {sent.size} of {people.length} messaged
          </p>
          <ul className="divide-y divide-[var(--color-line)] rounded-[var(--radius-md)] border border-[var(--color-line)]">
            {people.map((p) => (
              <li key={p.key} className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5">
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{p.name || "—"}</span>
                  <span className="block font-mono text-xs text-[var(--color-subtle)]">+{p.number}</span>
                </span>
                <a
                  href={`https://wa.me/${p.number}?text=${encodeURIComponent(message(p.name))}`}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => setSent((s) => new Set(s).add(p.key))}
                  className={`btn btn-sm shrink-0 ${sent.has(p.key) ? "btn-ghost" : "btn-soft"}`}
                >
                  {sent.has(p.key) ? <><IconCheck size={14} /> Sent</> : <><IconWhatsapp size={14} /> Message</>}
                </a>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
