"use client";

import { confirmDialog } from "@/lib/confirm-dialog";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Alert, Spinner } from "@/components/forms";
import { IconCheck, IconPlus, IconTrash } from "@/components/icons";
import { ReorderList } from "@/components/reorder-list";

export interface HouseRow {
  id: string;
  name: string;
  color: string | null;
  motto: string | null;
  sort_order: number;
  members: number;
}
export interface ClassRow {
  id: string;
  name: string;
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

function uniqueName(base: string, taken: string[]) {
  const lower = new Set(taken.map((t) => t.toLowerCase()));
  if (!lower.has(base.toLowerCase())) return base;
  for (let i = 2; ; i++) if (!lower.has(`${base} ${i}`.toLowerCase())) return `${base} ${i}`;
}

async function reorder(kind: "class" | "house" | "hostel", ids: string[]) {
  const { error } = await createClient().rpc("reorder_items", { p_kind: kind, p_ids: ids });
  return error ? error.message : null;
}

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)}
      className="flex items-center gap-2.5 text-sm font-medium"
    >
      <span className={`relative h-6 w-11 shrink-0 rounded-full transition ${on ? "bg-[var(--color-brand-fill)]" : "bg-[var(--color-switch-off)]"}`}>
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
  classes: initialClasses = null,
  typedClasses = [],
  otherSets,
}: {
  setId: string;
  institutionId: string;
  institutionName: string;
  hasHouses: boolean;
  hasHostels: boolean;
  houses: HouseRow[];
  hostels: HostelRow[];
  /** Null for schools that use courses instead of classes. */
  classes?: ClassRow[] | null;
  /** Classes members typed in themselves that aren't on the list yet. */
  typedClasses?: string[];
  otherSets: number;
}) {
  const router = useRouter();
  const supabase = createClient();
  const [houses, setHouses] = useState(initialHouses);
  const [hostels, setHostels] = useState(initialHostels);
  const [classes, setClasses] = useState(initialClasses ?? []);
  const [error, setError] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const run = (fn: () => Promise<{ error: { message: string } | null } | void>) =>
    start(async () => {
      setError(null);
      const res = await fn();
      if (res && res.error) {
        setError(
          /duplicate|unique/i.test(res.error.message)
            ? "Two items can't share the same name — pick a different one."
            : res.error.message,
        );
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

  const saveClass = (c: ClassRow) =>
    run(async () => {
      if (!c.name.trim()) return { error: { message: "A class needs a name." } };
      return supabase.from("institution_classes").update({ name: c.name.trim() }).eq("id", c.id);
    });
  const addClass = (name?: string) =>
    run(async () => {
      const { data, error } = await supabase
        .from("institution_classes")
        .insert({ institution_id: institutionId, name: name ?? uniqueName("New class", classes.map((x) => x.name)), sort_order: classes.length + 1 })
        .select("id, name, sort_order")
        .single();
      if (data) setClasses((prev) => [...prev, { ...data, members: 0 } as ClassRow]);
      return { error };
    });
  const deleteClass = async (c: ClassRow) => {
    if (!(await confirmDialog(`Delete ${c.name} from the list?${c.members ? ` ${c.members} member${c.members === 1 ? " has" : "s have"} it on their profile and will keep it.` : ""}`))) return;
    run(async () => {
      const res = await supabase.from("institution_classes").delete().eq("id", c.id);
      if (!res.error) setClasses((prev) => prev.filter((x) => x.id !== c.id));
      return res;
    });
  };
  const listed = new Set(classes.map((c) => c.name.trim().toLowerCase()));
  const suggestions = typedClasses.filter((t) => !listed.has(t.toLowerCase()));

  const saveHouse = (h: HouseRow) =>
    run(async () => {
      if (!h.name.trim()) return { error: { message: "A house needs a name." } };
      if (h.name.trim().length > 60) return { error: { message: "Keep house names under 60 characters." } };
      if (h.color && !/^#[0-9a-f]{6}$/i.test(h.color)) return { error: { message: "Pick a colour from the colour picker." } };
      return supabase.from("institution_houses").update({ name: h.name.trim(), color: h.color, motto: h.motto?.trim() || null }).eq("id", h.id);
    });
  const addHouse = () =>
    run(async () => {
      const { data, error } = await supabase
        .from("institution_houses")
        .insert({ institution_id: institutionId, name: uniqueName("New house", houses.map((x) => x.name)), color: "#0898A0", sort_order: houses.length + 1 })
        .select("id, name, color, motto, sort_order")
        .single();
      if (data) setHouses((prev) => [...prev, { ...data, members: 0 } as HouseRow]);
      return { error };
    });
  const deleteHouse = async (h: HouseRow) => {
    if (!(await confirmDialog(`Delete ${h.name}?${h.members ? ` ${h.members} member${h.members === 1 ? " has" : "s have"} it on their profile and will be left without a house.` : ""}`))) return;
    run(async () => {
      const res = await supabase.from("institution_houses").delete().eq("id", h.id);
      if (!res.error) setHouses((prev) => prev.filter((x) => x.id !== h.id));
      return res;
    });
  };

  const saveHostel = (h: HostelRow) =>
    run(async () => {
      if (!h.name.trim()) return { error: { message: "A hostel needs a name." } };
      if (h.name.trim().length > 60) return { error: { message: "Keep hostel names under 60 characters." } };
      return supabase.from("institution_hostels").update({ name: h.name.trim(), gender: h.gender || null }).eq("id", h.id);
    });
  const addHostel = () =>
    run(async () => {
      const { data, error } = await supabase
        .from("institution_hostels")
        .insert({ institution_id: institutionId, name: uniqueName("New hostel", hostels.map((x) => x.name)), sort_order: hostels.length + 1 })
        .select("id, name, gender, sort_order")
        .single();
      if (data) setHostels((prev) => [...prev, { ...data, members: 0 } as HostelRow]);
      return { error };
    });
  const deleteHostel = async (h: HostelRow) => {
    if (!(await confirmDialog(`Delete ${h.name}?${h.members ? ` ${h.members} member${h.members === 1 ? " has" : "s have"} it on their profile and will be left without a hostel.` : ""}`))) return;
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
          These lists belong to {institutionName}, so the {otherSets} other set{otherSets === 1 ? "" : "s"} from your school see the same {initialClasses ? "classes, houses" : "houses"} and hostels.
        </Alert>
      ) : null}
      {error ? <Alert tone="error">{error}</Alert> : null}
      {savedAt && !error ? (
        <p className="flex items-center gap-1.5 text-xs text-[var(--color-positive-ink)]"><IconCheck size={13} /> Saved {savedAt}</p>
      ) : null}

      {initialClasses ? (
        <section className="space-y-3">
          <div>
            <h2 className="t-h3">Classes</h2>
            <p className="mt-1 text-sm text-[var(--color-muted)]">
              The classes your set finished in, such as SS3 Science A. Once there&apos;s a list, members pick from it instead of typing their own.
            </p>
          </div>
          {classes.length ? (
            <ReorderList
              items={classes}
              getId={(c) => c.id}
              label="class"
              onReorder={async (ids, next) => {
                setClasses(next);
                return reorder("class", ids);
              }}
              renderItem={(c, controls) => {
                const i = classes.findIndex((x) => x.id === c.id);
                return (
                  <div className="card grid grid-cols-[auto_1fr_auto] items-center gap-2 p-3">
                    {controls}
                    <input
                      className="field" aria-label="Class name" value={c.name} maxLength={60} required
                      onChange={(e) => setClasses((prev) => prev.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))}
                      onBlur={() => saveClass(classes[i])}
                    />
                    <div className="flex items-center gap-2">
                      <span className="hidden text-xs text-[var(--color-subtle)] sm:inline">{c.members} member{c.members === 1 ? "" : "s"}</span>
                      <button type="button" onClick={() => deleteClass(c)} className="btn btn-quiet btn-icon text-[var(--color-critical-ink)]" aria-label={`Delete ${c.name}`}>
                        <IconTrash size={15} />
                      </button>
                    </div>
                  </div>
                );
              }}
            />
          ) : null}
          {suggestions.length ? (
            <div>
              <p className="text-xs text-[var(--color-muted)]">Members have typed these. Tap one to add it to the list.</p>
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {suggestions.map((t) => (
                  <li key={t}>
                    <button type="button" disabled={pending} onClick={() => addClass(t)} className="chip min-h-8 hover:border-[var(--color-brand)]">+ {t}</button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <button type="button" onClick={() => addClass()} disabled={pending} className="btn btn-soft btn-sm">
            {pending ? <Spinner /> : <IconPlus size={14} />} Add a class
          </button>
        </section>
      ) : null}

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="t-h3">Houses</h2>
          <Toggle on={hasHouses} onChange={(v) => setFeature("houses", v)} label={hasHouses ? "Shown on profiles" : "Hidden"} />
        </div>
        {hasHouses ? (
          <>
            <ReorderList
              items={houses}
              getId={(h) => h.id}
              label="house"
              onReorder={async (ids, next) => {
                setHouses(next);
                return reorder("house", ids);
              }}
              renderItem={(h, controls) => {
                const i = houses.findIndex((x) => x.id === h.id);
                return (
                  <div className="card grid grid-cols-[auto_3rem_1fr] items-center gap-2 p-3 sm:grid-cols-[auto_3rem_1fr_1fr_auto]">
                    {controls}
                    <input
                      type="color" aria-label={`${h.name} colour`} value={h.color ?? "#0898A0"}
                      onChange={(e) => setHouses((prev) => prev.map((x, j) => (j === i ? { ...x, color: e.target.value } : x)))}
                      onBlur={() => saveHouse(houses[i])}
                      className="h-11 w-full cursor-pointer rounded-[var(--radius-sm)] border border-[var(--color-line)] bg-transparent p-1"
                    />
                    <input
                      className="field" aria-label="House name" value={h.name} maxLength={60} required
                      onChange={(e) => setHouses((prev) => prev.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))}
                      onBlur={() => saveHouse(houses[i])}
                    />
                    <input
                      className="field col-span-3 sm:col-span-1" aria-label="Motto" placeholder="Motto (optional)" value={h.motto ?? ""} maxLength={120}
                      onChange={(e) => setHouses((prev) => prev.map((x, j) => (j === i ? { ...x, motto: e.target.value } : x)))}
                      onBlur={() => saveHouse(houses[i])}
                    />
                    <div className="col-span-3 flex items-center justify-between gap-2 sm:col-span-1 sm:justify-end">
                      <span className="text-xs text-[var(--color-subtle)]">{h.members} member{h.members === 1 ? "" : "s"}</span>
                      <button type="button" onClick={() => deleteHouse(h)} className="btn btn-quiet btn-icon text-[var(--color-critical-ink)]" aria-label={`Delete ${h.name}`}>
                        <IconTrash size={15} />
                      </button>
                    </div>
                  </div>
                );
              }}
            />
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
            <ReorderList
              items={hostels}
              getId={(h) => h.id}
              label="hostel"
              onReorder={async (ids, next) => {
                setHostels(next);
                return reorder("hostel", ids);
              }}
              renderItem={(h, controls) => {
                const i = hostels.findIndex((x) => x.id === h.id);
                return (
                  <div className="card grid grid-cols-[auto_1fr] items-center gap-2 p-3 sm:grid-cols-[auto_1fr_9rem_auto]">
                    {controls}
                    <input
                      className="field" aria-label="Hostel name" value={h.name} maxLength={60} required
                      onChange={(e) => setHostels((prev) => prev.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))}
                      onBlur={() => saveHostel(hostels[i])}
                    />
                    <select
                      className="field col-span-2 sm:col-span-1" aria-label="For" value={h.gender ?? ""}
                      onChange={(e) => {
                        const next = { ...h, gender: e.target.value || null };
                        setHostels((prev) => prev.map((x, j) => (j === i ? next : x)));
                        saveHostel(next);
                      }}
                    >
                      {GENDERS.map((g) => <option key={g.v} value={g.v}>{g.l}</option>)}
                    </select>
                    <div className="col-span-2 flex items-center justify-between gap-2 sm:col-span-1 sm:justify-end">
                      <span className="text-xs text-[var(--color-subtle)]">{h.members} member{h.members === 1 ? "" : "s"}</span>
                      <button type="button" onClick={() => deleteHostel(h)} className="btn btn-quiet btn-icon text-[var(--color-critical-ink)]" aria-label={`Delete ${h.name}`}>
                        <IconTrash size={15} />
                      </button>
                    </div>
                  </div>
                );
              }}
            />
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
