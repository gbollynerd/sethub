"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Alert, Spinner } from "@/components/forms";
import { IconEdit, IconPlus, IconTrash } from "@/components/icons";

export interface PermissionDef {
  key: string;
  category: string;
  label: string;
}

export interface EditableRole {
  id: string;
  key: string;
  name: string;
  description: string | null;
  permissions: string[];
  is_owner_role: boolean;
  holders: number;
}

function slugKey(name: string) {
  return (
    name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40) ||
    "role"
  ) + "_" + Math.random().toString(36).slice(2, 6);
}

/** Checkbox grid of every permission, grouped by category. */
function PermissionPicker({
  catalogue,
  value,
  onChange,
}: {
  catalogue: PermissionDef[];
  value: Set<string>;
  onChange: (next: Set<string>) => void;
}) {
  const categories = useMemo(() => Array.from(new Set(catalogue.map((p) => p.category))), [catalogue]);

  const toggle = (key: string) => {
    const next = new Set(value);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    onChange(next);
  };
  const toggleCategory = (cat: string, on: boolean) => {
    const next = new Set(value);
    for (const p of catalogue.filter((x) => x.category === cat)) {
      if (on) next.add(p.key);
      else next.delete(p.key);
    }
    onChange(next);
  };

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {categories.map((cat) => {
        const perms = catalogue.filter((p) => p.category === cat);
        const allOn = perms.every((p) => value.has(p.key));
        return (
          <fieldset key={cat} className="rounded-[var(--radius-sm)] border border-[var(--color-line)] p-3">
            <legend className="flex w-full items-center justify-between gap-2 px-1">
              <span className="t-eyebrow">{cat}</span>
            </legend>
            <button
              type="button"
              onClick={() => toggleCategory(cat, !allOn)}
              className="mb-2 text-[0.7rem] font-medium text-[var(--color-brand-dark)] hover:underline"
            >
              {allOn ? "Clear all" : "Select all"}
            </button>
            <ul className="space-y-1.5">
              {perms.map((p) => (
                <li key={p.key}>
                  <label className="flex cursor-pointer items-start gap-2 text-sm leading-snug">
                    <input
                      type="checkbox"
                      checked={value.has(p.key)}
                      onChange={() => toggle(p.key)}
                      className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--color-brand)]"
                    />
                    {p.label}
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
        );
      })}
    </div>
  );
}

/** Edit / delete controls rendered inside each role card. */
export function RoleEditor({ setId, role, catalogue }: { setId: string; role: EditableRole; catalogue: PermissionDef[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(role.name);
  const [description, setDescription] = useState(role.description ?? "");
  const [perms, setPerms] = useState(() => new Set(role.permissions));
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (role.is_owner_role) {
    return (
      <p className="mt-3 text-xs text-[var(--color-subtle)]">
        The Owner role always has every permission and can&apos;t be edited.
      </p>
    );
  }

  const isMember = role.key === "member";

  const save = () =>
    start(async () => {
      setError(null);
      if (!name.trim()) {
        setError("Give the role a name.");
        return;
      }
      const supabase = createClient();
      const { data, error: err } = await supabase
        .from("set_roles")
        .update({ name: name.trim(), description: description.trim() || null, permissions: Array.from(perms) })
        .eq("id", role.id)
        .eq("set_id", setId)
        .select("id");
      if (err || !data?.length) {
        setError(err?.message ?? "You don't have permission to edit roles.");
        return;
      }
      setOpen(false);
      router.refresh();
    });

  const remove = () => {
    const warn = role.holders
      ? `${role.holders} ${role.holders === 1 ? "person holds" : "people hold"} this role and will lose its permissions. `
      : "";
    if (!window.confirm(`Delete the "${role.name}" role? ${warn}This can't be undone.`)) return;
    start(async () => {
      setError(null);
      const supabase = createClient();
      const { data, error: err } = await supabase
        .from("set_roles")
        .delete()
        .eq("id", role.id)
        .eq("set_id", setId)
        .select("id");
      if (err || !data?.length) {
        setError(err?.message ?? "You don't have permission to delete roles.");
        return;
      }
      router.refresh();
    });
  };

  if (!open) {
    return (
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <button type="button" onClick={() => setOpen(true)} className="btn btn-soft btn-sm">
          <IconEdit size={14} /> Edit permissions
        </button>
        {!isMember ? (
          <button
            type="button"
            onClick={remove}
            disabled={pending}
            className="btn btn-quiet btn-sm text-[var(--color-critical)] hover:bg-[var(--color-critical-soft)]"
          >
            {pending ? <Spinner size={14} /> : <IconTrash size={14} />} Delete
          </button>
        ) : null}
        {error ? <p className="w-full text-xs text-[var(--color-critical)]">{error}</p> : null}
      </div>
    );
  }

  return (
    <div className="mt-4 space-y-3 border-t border-[var(--color-line)] pt-4">
      {error ? <Alert tone="error">{error}</Alert> : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="field-label" htmlFor={`role-n-${role.id}`}>Role name</label>
          <input id={`role-n-${role.id}`} className="field" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div>
          <label className="field-label" htmlFor={`role-d-${role.id}`}>Description</label>
          <input id={`role-d-${role.id}`} className="field" value={description} onChange={(e) => setDescription(e.target.value)} />
        </div>
      </div>
      {isMember ? (
        <p className="text-xs text-[var(--color-caution)]">
          Every member holds this role — anything you tick here, everyone in the set can do.
        </p>
      ) : null}
      <PermissionPicker catalogue={catalogue} value={perms} onChange={setPerms} />
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setOpen(false)} className="btn btn-ghost btn-sm">Cancel</button>
        <button type="button" onClick={save} disabled={pending} className="btn btn-primary btn-sm">
          {pending ? <><Spinner /> Saving…</> : `Save · ${perms.size} permissions`}
        </button>
      </div>
    </div>
  );
}

/** "New role" form at the top of the roles page. */
export function NewRoleForm({ setId, catalogue }: { setId: string; catalogue: PermissionDef[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [perms, setPerms] = useState(() => new Set<string>(["members.view"]));
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const create = () =>
    start(async () => {
      setError(null);
      if (!name.trim()) {
        setError("Give the role a name.");
        return;
      }
      const supabase = createClient();
      const { error: err } = await supabase.from("set_roles").insert({
        set_id: setId,
        key: slugKey(name),
        name: name.trim(),
        description: description.trim() || null,
        permissions: Array.from(perms),
        is_system: false,
        rank: 500,
      });
      if (err) {
        setError(err.message);
        return;
      }
      setOpen(false);
      setName("");
      setDescription("");
      setPerms(new Set(["members.view"]));
      router.refresh();
    });

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="btn btn-primary btn-sm">
        <IconPlus size={15} /> New role
      </button>
    );
  }

  return (
    <div className="card w-full space-y-3 p-5">
      <h3 className="t-h3">Create a role</h3>
      {error ? <Alert tone="error">{error}</Alert> : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="field-label" htmlFor="new-role-name">Role name</label>
          <input id="new-role-name" className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="Reunion Committee Lead" autoFocus />
        </div>
        <div>
          <label className="field-label" htmlFor="new-role-desc">Description</label>
          <input id="new-role-desc" className="field" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What this person is responsible for" />
        </div>
      </div>
      <PermissionPicker catalogue={catalogue} value={perms} onChange={setPerms} />
      <div className="flex gap-2">
        <button type="button" onClick={() => setOpen(false)} className="btn btn-ghost btn-sm">Cancel</button>
        <button type="button" onClick={create} disabled={pending} className="btn btn-primary btn-sm">
          {pending ? <><Spinner /> Creating…</> : "Create role"}
        </button>
      </div>
    </div>
  );
}
