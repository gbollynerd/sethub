"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { promptDialog } from "@/lib/confirm-dialog";
import { createClient } from "@/lib/supabase/client";
import { prepareLogo } from "@/lib/prepare-logo";
import { Alert, Spinner } from "@/components/forms";
import { Avatar, Badge } from "@/components/ui";
import { IconChevron, IconPlus, IconSearch, IconUpload } from "@/components/icons";

export type SchoolRow = {
  id: string;
  name: string;
  short_name: string;
  aka: string;
  type: string;
  city: string;
  state: string;
  website: string;
  founded_year: string;
  logo_url: string | null;
  is_active: boolean;
  sets: number;
  members: number;
  latest_set: string | null;
};

const TYPES: Array<{ value: string; label: string }> = [
  { value: "secondary_school", label: "Secondary school" },
  { value: "university", label: "University" },
  { value: "polytechnic", label: "Polytechnic" },
  { value: "college_of_education", label: "College of education" },
  { value: "technical_school", label: "Technical school" },
  { value: "vocational", label: "Vocational institution" },
  { value: "primary_school", label: "Primary school" },
  { value: "seminary", label: "Seminary" },
  { value: "other", label: "Other" },
];
const typeLabel = (t: string) => TYPES.find((x) => x.value === t)?.label ?? t;

/** What a school of each type has, for new schools (matches the seeded directory). */
function flagsFor(type: string) {
  const tertiary = ["university", "polytechnic", "college_of_education"].includes(type);
  const secondary = ["secondary_school", "primary_school", "seminary"].includes(type);
  return {
    has_houses: secondary,
    has_hostels: tertiary || secondary,
    has_faculties: tertiary,
    has_departments: tertiary || type === "technical_school",
    has_prefects: secondary || type === "technical_school",
  };
}

const slugify = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);

type Filter = "all" | "with_sets" | "no_crest" | "hidden";
const PAGE = 25;

/** The school directory for SetHub admins: search, add, edit, crests, hide. */
export function SchoolManager({ initial, canCreateSets = false }: { initial: SchoolRow[]; canCreateSets?: boolean }) {
  const router = useRouter();
  const [rows, setRows] = useState(initial);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [type, setType] = useState("");
  const [shown, setShown] = useState(PAGE);
  const [adding, setAdding] = useState(false);
  const [flash, setFlash] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  const counts = useMemo(() => {
    const active = rows.filter((r) => r.is_active);
    return {
      total: active.length,
      withSets: active.filter((r) => r.sets > 0).length,
      noCrest: active.filter((r) => r.sets > 0 && !r.logo_url).length,
      hidden: rows.length - active.length,
    };
  }, [rows]);

  const list = useMemo(() => {
    const term = q.trim().toLowerCase();
    return rows
      .filter((r) => (filter === "hidden" ? !r.is_active : r.is_active))
      .filter((r) => filter !== "with_sets" || r.sets > 0)
      .filter((r) => filter !== "no_crest" || (!r.logo_url && r.sets > 0))
      .filter((r) => !type || r.type === type)
      .filter((r) => !term || `${r.name} ${r.short_name} ${r.aka} ${r.city} ${r.state}`.toLowerCase().includes(term))
      // Schools with sets first (most recent first set on top), then A–Z.
      .sort((a, b) => (b.sets > 0 ? 1 : 0) - (a.sets > 0 ? 1 : 0) || String(b.latest_set ?? "").localeCompare(String(a.latest_set ?? "")) || a.name.localeCompare(b.name));
  }, [rows, q, filter, type]);

  const update = (id: string, patch: Partial<SchoolRow>) => setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)));

  const tiles: Array<{ key: Filter; label: string; value: number }> = [
    { key: "all", label: "Schools", value: counts.total },
    { key: "with_sets", label: "With sets", value: counts.withSets },
    { key: "no_crest", label: "Sets but no crest", value: counts.noCrest },
    { key: "hidden", label: "Hidden", value: counts.hidden },
  ];

  return (
    <div className="mt-6">
      <nav className="grid grid-cols-2 gap-2.5 lg:grid-cols-4" aria-label="Filter schools">
        {tiles.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => { setFilter(t.key); setShown(PAGE); }}
            aria-pressed={filter === t.key}
            className={`card p-4 text-left transition ${filter === t.key ? "border-[var(--color-brand-strong)] ring-2 ring-[var(--color-brand-soft)]" : "card-hover"}`}
          >
            <span className="block text-sm text-[var(--color-muted)]">{t.label}</span>
            <span className="tabular mt-1 block font-display text-2xl font-semibold">{t.value}</span>
          </button>
        ))}
      </nav>

      <div className="mt-5 flex flex-col gap-2.5 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <IconSearch size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--color-subtle)]" />
          <input
            type="search"
            aria-label="Search schools"
            placeholder="Search by name, short name or town"
            value={q}
            onChange={(e) => { setQ(e.target.value); setShown(PAGE); }}
            className="field pl-10"
          />
        </div>
        <select aria-label="School type" className="field sm:w-56" value={type} onChange={(e) => { setType(e.target.value); setShown(PAGE); }}>
          <option value="">All types</option>
          {TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
        </select>
        <button type="button" className="btn btn-primary" onClick={() => setAdding((v) => !v)} aria-expanded={adding}>
          <IconPlus size={16} /> Add a school
        </button>
      </div>

      {flash ? <div className="mt-4"><Alert tone={flash.tone}>{flash.text}</Alert></div> : null}

      {adding ? (
        <AddSchool
          existing={rows}
          onDone={(row) => {
            setRows((rs) => [row, ...rs]);
            setAdding(false);
            setFlash({ tone: "success", text: `Added ${row.name}. Add its crest below when you have it.` });
            setQ(row.name);
            router.refresh();
          }}
        />
      ) : null}

      <p className="mt-5 text-sm text-[var(--color-muted)]" role="status">
        {list.length} {list.length === 1 ? "school" : "schools"}
      </p>
      <ul className="mt-2 space-y-2">
        {list.slice(0, shown).map((r) => (
          <SchoolItem key={r.id} row={r} canCreateSets={canCreateSets} onChange={(patch) => update(r.id, patch)}
            onDeleted={() => { setRows((rs) => rs.filter((x) => x.id !== r.id)); setFlash({ tone: "success", text: `${r.name} was deleted.` }); router.refresh(); }} />
        ))}
      </ul>
      {list.length > shown ? (
        <div className="mt-4 text-center">
          <button type="button" className="btn btn-ghost" onClick={() => setShown((n) => n + PAGE)}>
            Show {Math.min(PAGE, list.length - shown)} more
          </button>
        </div>
      ) : null}
      {!list.length ? (
        <p className="card mt-2 px-5 py-8 text-center text-sm text-[var(--color-muted)]">No schools match.</p>
      ) : null}
    </div>
  );
}

function TextInput({ id, label, value, onChange, placeholder, required, type = "text" }: {
  id: string; label: string; value: string; onChange: (v: string) => void; placeholder?: string; required?: boolean; type?: string;
}) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="field-label">
        {label}{required ? <span className="ml-0.5 text-[var(--color-critical-ink)]">*</span> : null}
      </label>
      <input id={id} type={type} className="field" value={value} placeholder={placeholder} required={required} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

function TypeSelect({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="field-label">Type<span className="ml-0.5 text-[var(--color-critical-ink)]">*</span></label>
      <select id={id} className="field" value={value} onChange={(e) => onChange(e.target.value)}>
        {TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
      </select>
    </div>
  );
}

function AddSchool({ existing, onDone }: { existing: SchoolRow[]; onDone: (row: SchoolRow) => void }) {
  const [v, setV] = useState({ name: "", short_name: "", type: "secondary_school", city: "", state: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof v) => (val: string) => setV((x) => ({ ...x, [k]: val }));

  const similar = useMemo(() => {
    const words = v.name.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 3 && !["school", "college", "university", "secondary", "government", "federal", "state", "high"].includes(w));
    if (!words.length) return [];
    return existing.filter((r) => words.some((w) => r.name.toLowerCase().includes(w))).slice(0, 4);
  }, [v.name, existing]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const name = v.name.trim().replace(/\s+/g, " ");
    if (name.length < 3) return setError("Enter the school's full name.");
    if (existing.some((r) => r.name.toLowerCase() === name.toLowerCase())) return setError("That school is already in the directory.");
    setBusy(true);
    const row = {
      name,
      slug: slugify(name),
      short_name: v.short_name.trim() || null,
      type: v.type,
      city: v.city.trim() || null,
      state: v.state.trim() || null,
      ...flagsFor(v.type),
    };
    const { data, error: err } = await createClient().from("institutions").insert(row).select("id, created_at").single();
    setBusy(false);
    if (err || !data) {
      return setError(/duplicate|unique/i.test(err?.message ?? "") ? "A school with a very similar name is already in the directory." : "Couldn't add the school. Try again.");
    }
    onDone({
      id: data.id as string, name, short_name: row.short_name ?? "", aka: "", type: row.type, city: row.city ?? "", state: row.state ?? "",
      website: "", founded_year: "", logo_url: null, is_active: true, sets: 0, members: 0, latest_set: null,
    });
  }

  return (
    <form onSubmit={save} className="card mt-4 space-y-4 p-5">
      <h2 className="t-h3">Add a school</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <TextInput id="new-name" label="Full name" value={v.name} onChange={set("name")} placeholder="The school's full official name" required />
        <TextInput id="new-short" label="Short name" value={v.short_name} onChange={set("short_name")} placeholder="What alumni call it" />
        <TypeSelect id="new-type" value={v.type} onChange={set("type")} />
        <div className="grid grid-cols-2 gap-3">
          <TextInput id="new-city" label="Town or city" value={v.city} onChange={set("city")} />
          <TextInput id="new-state" label="State" value={v.state} onChange={set("state")} />
        </div>
      </div>
      {similar.length ? (
        <div className="rounded-[var(--radius-sm)] bg-[var(--color-caution-soft)] px-3.5 py-3 text-sm text-[var(--color-caution-ink)]">
          Already in the directory: {similar.map((s) => s.name).join(" · ")}. Check it isn&apos;t one of these.
        </div>
      ) : null}
      {error ? <Alert tone="error">{error}</Alert> : null}
      <button type="submit" className="btn btn-primary" disabled={busy}>
        {busy ? <Spinner /> : null} Add school
      </button>
    </form>
  );
}

function SchoolItem({ row, canCreateSets, onChange, onDeleted }: {
  row: SchoolRow; canCreateSets: boolean; onChange: (patch: Partial<SchoolRow>) => void; onDeleted: () => void;
}) {
  const [v, setV] = useState(row);
  const [busy, setBusy] = useState<"save" | "crest" | "remove" | "hide" | "delete" | null>(null);
  const [msg, setMsg] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [confirmHide, setConfirmHide] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const set = (k: keyof SchoolRow) => (val: string) => setV((x) => ({ ...x, [k]: val }));
  const base = `s-${row.id.slice(0, 8)}`;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const name = v.name.trim().replace(/\s+/g, " ");
    if (name.length < 3) return setMsg({ tone: "error", text: "Enter the school's full name." });
    const year = v.founded_year.trim() ? Number(v.founded_year) : null;
    if (year != null && (!Number.isInteger(year) || year < 1700 || year > new Date().getFullYear())) {
      return setMsg({ tone: "error", text: "Check the year founded." });
    }
    const website = v.website.trim();
    if (website && !/^https?:\/\//i.test(website)) return setMsg({ tone: "error", text: "The website must start with https://" });
    setBusy("save");
    const patch = {
      name,
      short_name: v.short_name.trim() || null,
      aka: v.aka.split(",").map((s) => s.trim()).filter(Boolean),
      type: v.type,
      city: v.city.trim() || null,
      state: v.state.trim() || null,
      website: website || null,
      founded_year: year,
    };
    const { error } = await createClient().from("institutions").update(patch).eq("id", row.id).select("id").single();
    setBusy(null);
    if (error) return setMsg({ tone: "error", text: "Couldn't save. Try again." });
    onChange({ ...v, name });
    setMsg({ tone: "success", text: "Saved." });
  }

  async function uploadCrest(f: File) {
    setMsg(null);
    if (!f.type.startsWith("image/")) return setMsg({ tone: "error", text: "Choose an image (PNG, JPG, WebP or SVG)." });
    if (f.size > 10 * 1024 * 1024) return setMsg({ tone: "error", text: "That image is over 10 MB." });
    setBusy("crest");
    try {
      const supabase = createClient();
      const blob = await prepareLogo(f);
      // A new file name each time, so the old crest can stay cached for a year.
      const path = `schools/${row.id}/crest-${Date.now()}.webp`;
      const { error: upErr } = await supabase.storage.from("branding").upload(path, blob, { contentType: "image/webp", cacheControl: "31536000" });
      if (upErr) throw new Error(/row-level|permission/i.test(upErr.message) ? "Only SetHub admins can add crests here." : upErr.message);
      const url = supabase.storage.from("branding").getPublicUrl(path).data.publicUrl;
      const { error } = await supabase.from("institutions").update({ logo_url: url }).eq("id", row.id).select("id").single();
      if (error) throw new Error("The crest uploaded but couldn't be saved. Try again.");
      setV((x) => ({ ...x, logo_url: url }));
      onChange({ logo_url: url });
      setMsg({ tone: "success", text: "Crest saved. Sets at this school that use the school logo show it now." });
    } catch (e) {
      setMsg({ tone: "error", text: e instanceof Error ? e.message : "Upload failed. Try again." });
    } finally {
      setBusy(null);
      if (file.current) file.current.value = "";
    }
  }

  async function removeCrest() {
    setMsg(null);
    setBusy("remove");
    const { error } = await createClient().from("institutions").update({ logo_url: null }).eq("id", row.id).select("id").single();
    setBusy(null);
    if (error) return setMsg({ tone: "error", text: "Couldn't remove the crest. Try again." });
    setV((x) => ({ ...x, logo_url: null }));
    onChange({ logo_url: null });
    setMsg({ tone: "success", text: "Crest removed." });
  }

  async function deleteSchool() {
    setMsg(null);
    const reason = await promptDialog({
      title: `Delete ${row.name}?`,
      message: "It's removed from the directory with its houses, hostels and department lists. This can't be undone.",
      label: "Reason (kept on record)", placeholder: "Duplicate entry", minLength: 5, confirmLabel: "Delete school", tone: "danger",
    });
    if (reason === null) return;
    setBusy("delete");
    const { error } = await createClient().rpc("platform_delete_school", { p_institution: row.id, p_reason: reason.trim() });
    setBusy(null);
    if (error) return setMsg({ tone: "error", text: error.message });
    onDeleted();
  }

  async function toggleHidden() {
    setMsg(null);
    setBusy("hide");
    const next = !v.is_active;
    const { error } = await createClient().from("institutions").update({ is_active: next }).eq("id", row.id).select("id").single();
    setBusy(null);
    setConfirmHide(false);
    if (error) return setMsg({ tone: "error", text: "Couldn't change that. Try again." });
    setV((x) => ({ ...x, is_active: next }));
    onChange({ is_active: next });
  }

  return (
    <li>
      <details className="group card overflow-hidden p-0">
        <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 sm:px-5 [&::-webkit-details-marker]:hidden">
          <Avatar name={row.short_name || row.name} src={row.logo_url} size={40} />
          <div className="min-w-0 flex-1">
            <p className="truncate font-display text-[0.95rem] font-semibold">{row.name}</p>
            <p className="truncate text-sm text-[var(--color-muted)]">
              {[typeLabel(row.type), [row.city, row.state].filter(Boolean).join(", ")].filter(Boolean).join(" · ")}
            </p>
          </div>
          <div className="hidden shrink-0 flex-wrap justify-end gap-1.5 sm:flex">
            {row.sets ? <Badge tone="brand">{row.sets} {row.sets === 1 ? "set" : "sets"} · {row.members} members</Badge> : null}
            {row.sets && !row.logo_url ? <Badge tone="caution">No crest</Badge> : null}
            {!row.is_active ? <Badge tone="critical">Hidden</Badge> : null}
          </div>
          <IconChevron size={16} className="shrink-0 rotate-90 text-[var(--color-subtle)] transition group-open:-rotate-90" />
        </summary>

        <div className="space-y-5 border-t border-[var(--color-line)] px-4 py-4 sm:px-5">
          <div className="flex flex-wrap gap-1.5 sm:hidden">
            {row.sets ? <Badge tone="brand">{row.sets} {row.sets === 1 ? "set" : "sets"} · {row.members} members</Badge> : null}
            {row.sets && !row.logo_url ? <Badge tone="caution">No crest</Badge> : null}
            {!row.is_active ? <Badge tone="critical">Hidden</Badge> : null}
          </div>

          {/* Crest */}
          <div className="flex flex-wrap items-center gap-4">
            <Avatar name={v.short_name || v.name} src={v.logo_url} size={64} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">Crest</p>
              <p className="text-sm text-[var(--color-muted)]">
                Square works best. It&apos;s cropped to a square and shown small, so a simple crest reads best.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <input ref={file} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="sr-only" id={`${base}-crest`}
                onChange={(e) => e.target.files?.[0] && uploadCrest(e.target.files[0])} />
              <label htmlFor={`${base}-crest`} className={`btn btn-ghost btn-sm cursor-pointer ${busy ? "pointer-events-none opacity-60" : ""}`}>
                {busy === "crest" ? <Spinner /> : <IconUpload size={15} />} {v.logo_url ? "Replace crest" : "Add crest"}
              </label>
              {v.logo_url ? (
                <button type="button" className="btn btn-quiet btn-sm" onClick={removeCrest} disabled={!!busy}>
                  {busy === "remove" ? <Spinner /> : null} Remove
                </button>
              ) : null}
            </div>
          </div>

          {/* Details */}
          <form onSubmit={save} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <TextInput id={`${base}-name`} label="Full name" value={v.name} onChange={set("name")} required />
              <TextInput id={`${base}-short`} label="Short name" value={v.short_name} onChange={set("short_name")} />
              <TextInput id={`${base}-aka`} label="Other names people search for" value={v.aka} onChange={set("aka")} placeholder="Separate with commas" />
              <TypeSelect id={`${base}-type`} value={v.type} onChange={set("type")} />
              <TextInput id={`${base}-city`} label="Town or city" value={v.city} onChange={set("city")} />
              <TextInput id={`${base}-state`} label="State" value={v.state} onChange={set("state")} />
              <TextInput id={`${base}-web`} label="Website" type="url" value={v.website} onChange={set("website")} placeholder="https://" />
              <TextInput id={`${base}-year`} label="Year founded" type="number" value={v.founded_year} onChange={set("founded_year")} />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button type="submit" className="btn btn-primary btn-sm" disabled={!!busy}>
                {busy === "save" ? <Spinner /> : null} Save changes
              </button>
              {confirmHide ? (
                <>
                  <span className="text-sm text-[var(--color-muted)]">
                    {v.is_active ? "Hide it from search? Existing sets keep working." : "Show it in search again?"}
                  </span>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={toggleHidden} disabled={!!busy}>
                    {busy === "hide" ? <Spinner /> : null} {v.is_active ? "Yes, hide" : "Yes, show"}
                  </button>
                  <button type="button" className="btn btn-quiet btn-sm" onClick={() => setConfirmHide(false)}>Cancel</button>
                </>
              ) : (
                <button type="button" className="btn btn-quiet btn-sm" onClick={() => setConfirmHide(true)}>
                  {v.is_active ? "Hide from search" : "Show in search"}
                </button>
              )}
            </div>
          </form>

          <div className="flex flex-wrap items-center gap-2 border-t border-[var(--color-line)] pt-4">
            {row.sets ? <Link href={`/platform/sets?show=sets&q=${encodeURIComponent(row.name)}`} className="btn btn-ghost btn-sm">See its {row.sets === 1 ? "set" : `${row.sets} sets`}</Link> : null}
            {canCreateSets && v.is_active ? <Link href={`/platform/new-set?school=${row.id}`} className="btn btn-ghost btn-sm">Add a set</Link> : null}
            {row.sets ? (
              <span className="text-xs text-[var(--color-subtle)]">To delete this school, delete its {row.sets === 1 ? "set" : "sets"} first.</span>
            ) : (
              <button type="button" className="btn btn-quiet btn-sm text-[var(--color-critical-ink)]" onClick={() => void deleteSchool()} disabled={!!busy}>
                {busy === "delete" ? <Spinner /> : null} Delete school…
              </button>
            )}
          </div>

          {msg ? <Alert tone={msg.tone}>{msg.text}</Alert> : null}
        </div>
      </details>
    </li>
  );
}
