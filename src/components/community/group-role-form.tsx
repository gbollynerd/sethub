"use client";

import { useState } from "react";
import { Spinner } from "@/components/forms";
import { GROUP_ROLE_OPTIONS } from "@/lib/group-roles";

/**
 * Change one person's group role.
 * It keeps its own busy and saved state, so it's right even if the page behind
 * it doesn't redraw after the save.
 * Not a form action: React resets those after saving, and a reset <select>
 * jumps to its first option instead of the role just saved.
 */
export function GroupRoleForm({ rowId, name, role, action }: {
  rowId: string; name: string; role: string; action: (formData: FormData) => Promise<void>;
}) {
  const [value, setValue] = useState(role);
  const [saved, setSaved] = useState(role);
  const [pending, setPending] = useState(false);
  // Follow a change made elsewhere, without undoing a choice that isn't saved yet.
  const [seen, setSeen] = useState(role);
  if (role !== seen) {
    setSeen(role);
    if (role !== saved) { setSaved(role); setValue(role); }
  }
  return (
    <form
      className="flex items-center gap-1.5"
      onSubmit={async (e) => {
        e.preventDefault();
        const data = new FormData();
        data.set("row_id", rowId);
        data.set("role", value);
        setPending(true);
        try {
          await action(data);
          setSaved(value);
        } finally {
          setPending(false);
        }
      }}
    >
      <select value={value} onChange={(e) => setValue(e.target.value)} disabled={pending} className="field w-auto py-1.5 pl-3 pr-8 text-sm" aria-label={`Role for ${name}`}>
        {GROUP_ROLE_OPTIONS.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
      </select>
      <button type="submit" className="btn btn-ghost btn-sm" disabled={pending || value === saved} aria-busy={pending}>
        {pending ? <Spinner /> : null} Save
      </button>
    </form>
  );
}
