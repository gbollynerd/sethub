"use client";

/** Tick or untick every checkbox named `name` inside the closest form. */
export function CheckAll({ name, label = "Select all" }: { name: string; label?: string }) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium">
      <input
        type="checkbox"
        className="h-4 w-4"
        onChange={(e) => {
          const form = e.currentTarget.closest("form");
          form?.querySelectorAll<HTMLInputElement>(`input[type=checkbox][name="${name}"]`).forEach((c) => {
            c.checked = e.currentTarget.checked;
          });
        }}
      />
      {label}
    </label>
  );
}
