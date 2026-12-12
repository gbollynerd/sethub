"use client";

import { useState } from "react";
import { IconSearch } from "@/components/icons";

/** Hides children marked data-filter whose text doesn't match what's typed. */
export function FilterList({ placeholder, targetId }: { placeholder: string; targetId: string }) {
  const [q, setQ] = useState("");
  const apply = (value: string) => {
    setQ(value);
    const v = value.trim().toLowerCase();
    document.querySelectorAll<HTMLElement>(`#${targetId} [data-filter]`).forEach((el) => {
      el.hidden = Boolean(v) && !(el.dataset.filter ?? "").includes(v);
    });
  };
  return (
    <label className="relative mb-3 block max-w-sm">
      <span className="sr-only">{placeholder}</span>
      <IconSearch size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-subtle)]" />
      <input value={q} onChange={(e) => apply(e.target.value)} placeholder={placeholder} className="field pl-9" />
    </label>
  );
}
