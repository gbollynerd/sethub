"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { IconSettings } from "@/components/icons";
import { Spinner } from "@/components/forms";

export const MEMBER_COLUMNS_COOKIE = "sh_member_cols";

/** Lets admins choose which columns show in the Manage members table. Saved in a cookie on this device. */
export function MemberColumnPicker({
  options,
  selected,
}: {
  options: Array<{ key: string; label: string }>;
  selected: string[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState<string[]>(selected);
  const [pending, start] = useTransition();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => setChosen(selected), [selected]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  const save = (next: string[]) => {
    setChosen(next);
    document.cookie = `${MEMBER_COLUMNS_COOKIE}=${encodeURIComponent(next.join(",") || "none")}; path=/; max-age=31536000; samesite=lax`;
    start(() => router.refresh());
  };

  const toggle = (key: string) =>
    save(chosen.includes(key) ? chosen.filter((k) => k !== key) : [...chosen, key]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="true"
        className="btn btn-quiet btn-sm whitespace-nowrap"
      >
        {pending ? <Spinner /> : <IconSettings size={15} />} Columns
      </button>
      {open ? (
        <div
          role="group"
          aria-label="Columns to show"
          className="absolute right-0 z-30 mt-2 w-60 rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-surface)] p-2 shadow-[var(--shadow-pop,var(--shadow-card))]"
        >
          <p className="px-2 pb-1.5 pt-1 text-xs text-[var(--color-subtle)]">Member and Actions always show.</p>
          {options.map((o) => (
            <label
              key={o.key}
              className="flex cursor-pointer items-center gap-2.5 rounded-[var(--radius-sm)] px-2 py-1.5 text-sm hover:bg-[var(--color-surface-2)]"
            >
              <input
                type="checkbox"
                className="h-4 w-4 accent-[var(--color-brand)]"
                checked={chosen.includes(o.key)}
                onChange={() => toggle(o.key)}
              />
              {o.label}
            </label>
          ))}
          <div className="mt-1 border-t border-[var(--color-line)] px-2 pt-2">
            <button type="button" className="text-xs font-medium text-[var(--color-brand-deep)]" onClick={() => save([])}>
              Hide all
            </button>
            <span className="mx-2 text-xs text-[var(--color-subtle)]">·</span>
            <button
              type="button"
              className="text-xs font-medium text-[var(--color-brand-deep)]"
              onClick={() => save(options.map((o) => o.key))}
            >
              Show all
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
