"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { IconSearch } from "@/components/icons";
import { Spinner } from "@/components/forms";

/** Writes one query-string param and navigates without a full reload. */
function useParamWriter() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();

  const write = (key: string, value: string) => {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    // Any change to search, filters, sort or page size starts again at page 1.
    if (key !== "page") next.delete("page");
    const qs = next.toString();
    start(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  };

  return { write, pending, params };
}

/**
 * Search box that filters as you type (debounced) — no Apply button needed.
 * The icon sits in a fixed-width gutter so it lines up with the text on every
 * screen size.
 */
export function LiveSearch({
  name = "q",
  placeholder = "Search…",
  label,
  className = "",
  size = "md",
}: {
  name?: string;
  placeholder?: string;
  /** Spoken name for screen readers when the placeholder is a short hint. */
  label?: string;
  className?: string;
  size?: "sm" | "md";
}) {
  const { write, pending, params } = useParamWriter();
  const [value, setValue] = useState(params.get(name) ?? "");
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const t = setTimeout(() => write(name, value.trim()), 280);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  return (
    <div className={`search-field ${size === "sm" ? "search-field-sm" : ""} ${className}`}>
      <span className="search-field-icon" aria-hidden="true">
        {pending ? <Spinner size={15} /> : <IconSearch size={size === "sm" ? 15 : 17} />}
      </span>
      <input
        type="search"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            write(name, value.trim());
          }
        }}
        placeholder={placeholder}
        aria-label={label ?? placeholder}
        className="field"
        autoComplete="off"
      />
    </div>
  );
}

/** Dropdown filter that applies the moment it changes. */
export function LiveSelect({
  name,
  label,
  options = [],
  groups = [],
  allLabel,
  className = "",
}: {
  name: string;
  label: string;
  options?: Array<{ value: string; label: string }>;
  /** Options under headings, shown after any plain ones. */
  groups?: Array<{ label: string; options: Array<{ value: string; label: string }> }>;
  allLabel: string;
  className?: string;
}) {
  const { write, params } = useParamWriter();
  return (
    <select
      value={params.get(name) ?? ""}
      onChange={(e) => write(name, e.target.value)}
      className={`field ${className}`}
      aria-label={label}
    >
      <option value="">{allLabel}</option>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
      {groups.map((g) => (
        <optgroup key={g.label} label={g.label}>
          {g.options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}
