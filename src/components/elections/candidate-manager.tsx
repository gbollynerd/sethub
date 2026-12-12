"use client";

import { confirmDialog } from "@/lib/confirm-dialog";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Alert, Spinner } from "@/components/forms";
import { Avatar, Badge, PersonLink } from "@/components/ui";
import { IconCheck, IconClose, IconUserPlus } from "@/components/icons";

export interface CandidateRow {
  id: string;
  membershipId?: string;
  name: string;
  avatar: string | null;
  manifesto: string | null;
  status: string;
}

export interface PositionRow {
  id: string;
  title: string;
  seats: number;
  candidates: CandidateRow[];
}

/** Approve / reject nominations and add candidates directly. */
export async function CandidateManager({
  positions,
  members,
  locked,
  setId,
}: {
  setId: string;
  positions: PositionRow[];
  members: Array<{ id: string; name: string; avatar: string | null }>;
  locked: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [addFor, setAddFor] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? members.filter((m) => m.name.toLowerCase().includes(q)).slice(0, 6) : [];
  }, [members, query]);

  const review = (id: string, status: "approved" | "rejected" | "pending") =>
    start(async () => {
      setError(null);
      const supabase = createClient();
      const { error: err } = await supabase.rpc("review_candidate", { p_candidate: id, p_status: status });
      if (err) setError(err.message);
      router.refresh();
    });

  const add = (positionId: string, membershipId: string) =>
    start(async () => {
      setError(null);
      const supabase = createClient();
      const { error: err } = await supabase.rpc("nominate_candidate", {
        p_position: positionId,
        p_membership: membershipId,
        p_manifesto: null,
      });
      if (err) {
        setError(err.message);
        return;
      }
      setAddFor(null);
      setQuery("");
      router.refresh();
    });

  const tone = (s: string) => (s === "approved" ? "positive" : s === "rejected" ? "critical" : "caution");

  return (
    <div className="space-y-4">
      {error ? <Alert tone="error">{error}</Alert> : null}
      {locked ? (
        <Alert tone="info">Voting has started, so the candidate list is locked.</Alert>
      ) : null}

      {positions.map((p) => (
        <section key={p.id} className="card p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="t-h3">{p.title}</h2>
              <p className="text-xs text-[var(--color-subtle)]">
                {p.seats} seat{p.seats === 1 ? "" : "s"} · {p.candidates.filter((c) => c.status === "approved").length} approved
              </p>
            </div>
            {!locked ? (
              <button type="button" onClick={() => setAddFor(addFor === p.id ? null : p.id)} className="btn btn-soft btn-sm">
                <IconUserPlus size={14} /> Add candidate
              </button>
            ) : null}
          </div>

          {addFor === p.id ? (
            <div className="mt-3 rounded-[var(--radius-sm)] border border-[var(--color-line)] p-3">
              <input
                className="field" autoFocus value={query} onChange={(e) => setQuery(e.target.value)}
                placeholder="Search members by name…"
              />
              <ul className="mt-2 space-y-1">
                {matches.map((m) => (
                  <li key={m.id}>
                    <button
                      type="button" disabled={pending} onClick={() => add(p.id, m.id)}
                      className="flex w-full items-center gap-2.5 rounded-[var(--radius-sm)] px-2 py-1.5 text-left text-sm hover:bg-[var(--color-surface-2)]"
                    >
                      <Avatar name={m.name} src={m.avatar} size={24} /> {m.name}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {p.candidates.length === 0 ? (
            <p className="mt-4 text-sm text-[var(--color-subtle)]">No nominations yet.</p>
          ) : (
            <ul className="mt-4 space-y-2.5">
              {p.candidates.map((c) => (
                <li key={c.id} className="rounded-[var(--radius-md)] border border-[var(--color-line)] p-3.5">
                  <div className="flex flex-wrap items-center gap-3">
                    <Avatar name={c.name} src={c.avatar} size={36} href={c.membershipId ? `/s/${setId}/people/${c.membershipId}` : null} />
                    <div className="min-w-0 flex-1">
                      <PersonLink href={c.membershipId ? `/s/${setId}/people/${c.membershipId}` : null} className="block truncate text-sm font-semibold">{c.name}</PersonLink>
                      <Badge tone={tone(c.status)}>{c.status}</Badge>
                    </div>
                    {!locked ? (
                      <div className="flex gap-1.5">
                        {c.status !== "approved" ? (
                          <button type="button" disabled={pending} onClick={() => review(c.id, "approved")} className="btn btn-soft btn-sm">
                            {pending ? <Spinner size={13} /> : <IconCheck size={14} />} Approve
                          </button>
                        ) : null}
                        {c.status !== "rejected" ? (
                          <button
                            type="button" disabled={pending}
                            onClick={async () => (await confirmDialog(`Reject ${c.name}'s nomination?`)) && review(c.id, "rejected")}
                            className="btn btn-quiet btn-sm text-[var(--color-critical-ink)]"
                          >
                            <IconClose size={14} /> Reject
                          </button>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                  {c.manifesto ? (
                    <p className="mt-2.5 whitespace-pre-wrap text-sm leading-relaxed text-[var(--color-muted)]">{c.manifesto}</p>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}
