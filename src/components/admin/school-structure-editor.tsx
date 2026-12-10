"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Alert, Spinner } from "@/components/forms";
import { IconCheck, IconPlus, IconTrash } from "@/components/icons";

export interface HouseRow {
  id: string;
  name: string;
  color: string | null;
  motto: string | null;
  sort_order: number;
  members: number;
}
export interface HostelRow {
  id: string;
  name: string;
  gender: string | null;
  sort_order: number;
  members: number;
}

const GENDERS = [
  { v: "", l: "Any" },
  { v: "boys", l: "Boys" },
  { v: "girls", l: "Girls" },
  { v: "mixed", l: "Mixed" },
];

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)}
      className="flex items-center gap-2.5 text-sm font-medium"
    >
      <span className={`relative h-6 w-11 shrink-0 rounded-full transition ${on ? "bg-[var(--color-brand)]" : "bg-[var(--color-line-strong)]"}`}>
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "left-[1.375rem]" : "left-0.5"}`} />
      </span>
      {label}
    </button>
  );
}

/**
 * Lets a set admin name the school's own houses and hostels. These belong to
 * the institution, so every set from the same school sees the same list.
 */
export function SchoolStructureEditor({
  setId,
  institutionId,
  institutionName,
  hasHouses,
  hasHostels,
  houses: initialHouses,
  hostels: initialHostels,
  otherSets,
}: {
  setId: string;
  institutionId: string;
  institutionName: string;
  hasHouses: boolean;
  hasHostels: boolean;
  houses: HouseRow[];
  hostels: HostelRow[];
  otherSets: number;
}) {
  const router = useRouter();
  const supabase = createClient();
  const [houses, setHouses] = useState(initialHouses);
  const [hostels, setHostels] = useState(initialHostels);
  const [error, setError] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const run = (fn: () => Promise<{ error: { message: string } | null } | void>) =>
    start(async () => {
      setError(null);
      const res = await fn();
      if (res && res.error) {
        setError(res.error.message);
        return;
      }
      setSavedAt(new Date().toLocaleTimeString());
      router.refresh();
    });

  const setFeature = (which: "houses" | "hostels", on: boolean) =>
    run(async () =>
      supabase.rpc("set_institution_features", {
        p_set: setId,
        p_houses: which === "houses" ? on : null,
        p_hostels: which === "hostels" ? on : null,
      }),
    );

  const saveHouse = (h: HouseRow) =>
    run(async () => {
      if (!h.name.trim()) return { error: { message: "A house needs a name." } };
      return supabase.from("institution_houses").update({ name: h.name.trim(), color: h.color, motto: h.motto?.trim() || null }).eq("id", h.id);
    });
  const addHouse = () =>
    run(async () => {
      const { data, error } = await supabase
        .from("institution_houses")
        .insert({ institution_id: institutionId, name: "New house", color: "#0898A0", sort_order: houses.length })
        .select("id, name, color, motto, sort_order")
        .single();
      if (data) setHouses((prev) => [...prev, { ...data, members: 0 } as HouseRow]);
      return { error };
    });
  const deleteHouse = (h: HouseRow) => {
    if (!window.confirm(`Delete ${h.name}?${h.members ? ` ${h.members} member${h.members === 1 ? " has" : "s have"} it on their profile and will be left without a house.` : ""}`)) return;
    run(async () => {
      const res = await supabase.from("institution_houses").delete().eq("id", h.id);
      if (!res.error) setHouses((prev) => prev.filter((x) => x.id !== h.id));
      return res;
    });
  };

  const saveHostel = (h: HostelRow) =>
    run(async () => {
      if (!h.name.trim()) return { error: { message: "A hostel needs a name." } };
      return supabase.from("institution_hostels").update({ name: h.name.trim(), gender: h.gender || null }).eq("id", h.id);
    });
  const addHostel = () =>
    run(async () => {
      const { data, error } = await supabase
        .from("institution_hostels")
        .insert({ institution_id: institutionId, name: "New hostel", sort_order: hostels.length })
        .select("id, name, gender, sort_order")
        .single();
      if (data) setHostels((prev) => [...prev, { ...data, members: 0 } as HostelRow]);
      return { error };
    });
  const deleteHostel = (h: HostelRow) => {
    if (!window.confirm(`Delete ${h.name}?${h.members ? ` ${h.members} member${h.members === 1 ? " has" : "s have"} it on their profile and will be left without a hostel.` : ""}`)) return;
    run(async () => {
      const res = await supabase.from("institution_hostels").delete().eq("id", h.id);
      if (!res.error) setHostels((prev) => prev.filter((x) => x.id !== h.id));
      return res;
    });
  };

  return (
    <div className="space-y-8">
      {otherSets > 0 ? (
        <Alert tone="info">
          These lists belong to {institutionName}, so the {otherSets} other set{otherSets === 1 ? "" : "s"} from your school see the same houses and hostels.
        </Alert>
      ) : null}
      {error ? <Alert tone="error">{error}</Alert> : null}
      {savedAt && !error ? (
        <p className="flex items-center gap-1.5 text-xs text-[var(--color-positive)]"><IconCheck size={13} /> Saved {savedAt}</p>
      ) : null}

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="t-h3">Houses</h2>
          <Toggle on={hasHouses} onChange={(v) => setFeature("houses", v)} label={hasHouses ? "Shown on profiles" : "Hidden"} />
        </div>
        {hasHouses ? (
          <>
            <ul className="space-y-2">
              {houses.map((h, i) => (
                <li key={h.id} className="card grid gap-2 p-3 sm:grid-cols-[3rem_1fr_1fr_auto] sm:items-center">
                  <input
                    type="color" aria-label={`${h.name} colour`} value={h.color ?? "#0898A0"}
                    onChange={(e) => setHouses((prev) => prev.map((x, j) => (j === i ? { ...x, color: e.target.value } : x)))}
                    onBlur={() => saveHouse(houses[i])}
                    className="h-11 w-full cursor-pointer rounded-[var(--radius-sm)] border border-[var(--color-line)] bg-transparent p-1"
                  />
                  <input
                    className="field" aria-label="House name" value={h.name}
                    onChange={(e) => setHouses((prev) => prev.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))}
                    onBlur={() => saveHouse(houses[i])}
                  />
                  <input
                    className="field" aria-label="Motto" placeholder="Motto (optional)" value={h.motto ?? ""}
                    onChange={(e) => setHouses((prev) => prev.map((x, j) => (j === i ? { ...x, motto: e.target.value } : x)))}
                    onBlur={() => saveHouse(houses[i])}
                  />
                  <div className="flex items-center justify-between gap-2 sm:justify-end">
                    <span className="text-xs text-[var(--color-subtle)]">{h.members} member{h.members === 1 ? "" : "s"}</span>
                    <button type="button" onClick={() => deleteHouse(h)} className="btn btn-quiet btn-icon text-[var(--color-critical)]" aria-label={`Delete ${h.name}`}>
                      <IconTrash size={15} />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
            <button type="button" onClick={addHouse} disabled={pending} className="btn btn-soft btn-sm">
              {pending ? <Spinner /> : <IconPlus size={14} />} Add a house
            </button>
          </>
        ) : (
          <p className="text-sm text-[var(--color-muted)]">Turn this on if your school had houses (sports / inter-house).</p>
        )}
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="t-h3">Hostels / boarding houses</h2>
          <Toggle on={hasHostels} onChange={(v) => setFeature("hostels", v)} label={hasHostels ? "Shown on profiles" : "Hidden"} />
        </div>
        {hasHostels ? (
          <>
            <ul className="space-y-2">
              {hostels.map((h, i) => (
                <li key={h.id} className="card grid gap-2 p-3 sm:grid-cols-[1fr_9rem_auto] sm:items-center">
                  <input
                    className="field" aria-label="Hostel name" value={h.name}
                    onChange={(e) => setHostels((prev) => prev.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))}
                    onBlur={() => saveHostel(hostels[i])}
                  />
                  <select
                    className="field" aria-label="For" value={h.gender ?? ""}
                    onChange={(e) => {
                      const next = { ...h, gender: e.target.value || null };
                      setHostels((prev) => prev.map((x, j) => (j === i ? next : x)));
                      saveHostel(next);
                    }}
                  >
                    {GENDERS.map((g) => <option key={g.v} value={g.v}>{g.l}</option>)}
                  </select>
                  <div className="flex items-center justify-between gap-2 sm:justify-end">
                    <span className="text-xs text-[var(--color-subtle)]">{h.members} member{h.members === 1 ? "" : "s"}</span>
                    <button type="button" onClick={() => deleteHostel(h)} className="btn btn-quiet btn-icon text-[var(--color-critical)]" aria-label={`Delete ${h.name}`}>
                      <IconTrash size={15} />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
            <button type="button" onClick={addHostel} disabled={pending} className="btn btn-soft btn-sm">
              {pending ? <Spinner /> : <IconPlus size={14} />} Add a hostel
            </button>
          </>
        ) : (
          <p className="text-sm text-[var(--color-muted)]">Turn this on if your school had boarding houses or halls of residence.</p>
        )}
      </section>
    </div>
  );
}
