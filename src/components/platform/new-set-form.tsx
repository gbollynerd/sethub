"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Alert, Spinner } from "@/components/forms";

type School = { id: string; name: string; place: string };

export function NewSetForm({ schools, initial, canVerify, canOpen, canAddSchool }: {
  schools: School[]; initial: School | null; canVerify: boolean; canOpen: boolean; canAddSchool: boolean;
}) {
  const [school, setSchool] = useState<School | null>(initial);
  const [q, setQ] = useState("");
  const [year, setYear] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [verified, setVerified] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [made, setMade] = useState<{ id: string; label: string; owner: boolean } | null>(null);
  const matches = useMemo(() => {
    const t = q.trim().toLowerCase();
    return t.length < 2 ? [] : schools.filter((s) => `${s.name} ${s.place}`.toLowerCase().includes(t)).slice(0, 8);
  }, [q, schools]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!school) return setError("Choose the school.");
    setBusy(true);
    const { data, error: err } = await createClient().rpc("platform_create_set", {
      p_institution: school.id, p_year: Number(year), p_name: name.trim() || null, p_owner_email: email.trim() || null, p_verified: verified && canVerify,
    });
    setBusy(false);
    if (err) return setError(err.message);
    setMade({ id: data as string, label: `${school.name} · ${name.trim() || `Class of ${year}`}`, owner: Boolean(email.trim()) });
  };

  if (made) {
    return (
      <div className="card mt-6 max-w-2xl p-6">
        <h2 className="t-h3">{made.label} is ready</h2>
        <p className="mt-1.5 text-sm text-[var(--color-muted)]">
          {made.owner ? "The owner has been told and can start inviting classmates." : "It has no owner yet. Invite the class, then choose one of them as the owner."}
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          {canOpen ? <a href={`/s/${made.id}/admin/invites`} className="btn btn-primary btn-sm">Create an invite link</a> : null}
          {canOpen ? <a href={`/s/${made.id}`} className="btn btn-ghost btn-sm">Open the set</a> : null}
          <a href="/platform/new-set" className="btn btn-quiet btn-sm">Create another</a>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={save} className="card mt-6 max-w-2xl space-y-5 p-5 sm:p-6">
      <div>
        <label htmlFor="school-q" className="field-label">School</label>
        {school ? (
          <div className="flex items-center justify-between gap-3 rounded-[var(--radius-sm)] border border-[var(--color-line)] px-3.5 py-3">
            <span className="min-w-0 text-sm"><strong className="font-semibold">{school.name}</strong>{school.place ? <span className="text-[var(--color-muted)]"> · {school.place}</span> : null}</span>
            <button type="button" className="btn btn-quiet btn-sm" onClick={() => setSchool(null)}>Change</button>
          </div>
        ) : (
          <>
            <input id="school-q" type="search" className="field" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name or town" autoComplete="off" />
            {matches.length ? (
              <ul className="mt-2 overflow-hidden rounded-[var(--radius-sm)] border border-[var(--color-line)]">
                {matches.map((s) => (
                  <li key={s.id} className="border-b border-[var(--color-line)] last:border-0">
                    <button type="button" className="w-full px-3.5 py-3 text-left text-sm hover:bg-[var(--color-surface-2)]" onClick={() => { setSchool(s); setQ(""); }}>
                      <strong className="font-semibold">{s.name}</strong>{s.place ? <span className="text-[var(--color-muted)]"> · {s.place}</span> : null}
                    </button>
                  </li>
                ))}
              </ul>
            ) : q.trim().length > 1 ? (
              <p className="mt-2 text-sm text-[var(--color-muted)]">No school matches. {canAddSchool ? <Link href="/platform/schools" className="link">Add it to the directory first</Link> : "Ask an admin who manages schools to add it."}</p>
            ) : null}
          </>
        )}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="set-year" className="field-label">Year they graduated</label>
          <input id="set-year" type="number" min={1960} max={2100} required className="field" value={year} onChange={(e) => setYear(e.target.value)} />
        </div>
        <div>
          <label htmlFor="set-name" className="field-label">Name (optional)</label>
          <input id="set-name" className="field" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} placeholder={year.length === 4 ? `Class of ${year}` : "Class of …"} />
        </div>
      </div>
      <div>
        <label htmlFor="set-owner" className="field-label">Owner&apos;s SetHub email (optional)</label>
        <input id="set-owner" type="email" className="field" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" />
        <p className="mt-1.5 text-xs text-[var(--color-subtle)]">They need an account already. Leave it empty to choose an owner later.</p>
      </div>
      {canVerify ? (
        <label className="flex cursor-pointer items-start gap-3 text-sm">
          <input type="checkbox" className="mt-1 accent-[var(--color-brand)]" checked={verified} onChange={(e) => setVerified(e.target.checked)} />
          <span><span className="block font-semibold">Mark as verified</span><span className="text-[var(--color-muted)]">Unlocks dues and fundraising. Only if you know who runs the class.</span></span>
        </label>
      ) : null}
      {error ? <Alert tone="error">{error}</Alert> : null}
      <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? <Spinner /> : null} Create set</button>
    </form>
  );
}
