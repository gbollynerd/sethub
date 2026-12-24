"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Spinner } from "@/components/forms";
import { LAYERS, type LayerPrefs } from "@/lib/calendar-layers";
import { whiteTextFill } from "@/lib/format";

/** Toggle calendar layers and pick a colour for each. Saved per member. */
export function LayerPicker({ membershipId, initial }: { membershipId: string; initial: LayerPrefs }) {
  const router = useRouter();
  const [prefs, setPrefs] = useState<LayerPrefs>(initial);
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const save = (next: LayerPrefs) => {
    setPrefs(next);
    start(async () => {
      setError(null);
      const { error: err } = await createClient()
        .from("set_memberships")
        .update({ calendar_prefs: { layers: next } })
        .eq("id", membershipId);
      if (err) setError(err.message);
      router.refresh();
    });
  };

  return (
    <div className="mb-5">
      <div className="no-scrollbar -mx-4 flex items-center gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
        {LAYERS.map((l) => {
          const p = prefs[l.key];
          return (
            <button
              key={l.key}
              type="button"
              onClick={() => save({ ...prefs, [l.key]: { ...p, on: !p.on } })}
              aria-pressed={p.on}
              className={`flex shrink-0 items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                p.on ? "border-transparent text-white" : "border-[var(--color-line)] bg-[var(--color-surface)] text-[var(--color-subtle)] line-through"
              }`}
              style={p.on ? { background: whiteTextFill(p.color) } : undefined}
            >
              {l.label}
            </button>
          );
        })}
        <button type="button" onClick={() => setOpen((v) => !v)} className="btn btn-quiet btn-sm shrink-0">
          {open ? "Done" : "Colours"}
        </button>
        {pending ? <Spinner size={14} /> : null}
      </div>
      {open ? (
        <div className="card mt-3 grid grid-cols-2 gap-2 p-3 sm:grid-cols-4">
          {LAYERS.map((l) => (
            <label key={l.key} className="flex items-center gap-2 text-xs font-medium">
              <input
                type="color"
                value={prefs[l.key].color}
                onChange={(e) => setPrefs({ ...prefs, [l.key]: { ...prefs[l.key], color: e.target.value } })}
                onBlur={() => save(prefs)}
                className="h-8 w-10 cursor-pointer rounded-[var(--radius-xs)] border border-[var(--color-line)] bg-transparent p-0.5"
                aria-label={`${l.label} colour`}
              />
              {l.label}
            </label>
          ))}
        </div>
      ) : null}
      {error ? <p className="mt-2 text-xs text-[var(--color-critical-ink)]">{error}</p> : null}
    </div>
  );
}
