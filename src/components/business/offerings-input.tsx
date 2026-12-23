"use client";

import { useRef, useState } from "react";
import { IconClose } from "@/components/icons";
import { MAX_OFFERINGS, MAX_OFFERING_LENGTH, parseOfferings } from "@/lib/business";

/** Products and services as tags. Enter, a comma or Add turns the text into a tag. */
export function OfferingsInput({ name, defaultValue = [] }: { name: string; defaultValue?: string[] }) {
  const [tags, setTags] = useState(() => parseOfferings(defaultValue.join(",")));
  const [text, setText] = useState("");
  const [said, setSaid] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const full = tags.length >= MAX_OFFERINGS;

  const add = (value: string) => {
    const next = parseOfferings([...tags, value].join(","));
    if (next.length > tags.length) setSaid(`Added ${next.slice(tags.length).join(", ")}`);
    setTags(next);
    setText("");
  };
  const remove = (tag: string) => {
    setTags((t) => t.filter((x) => x !== tag));
    setSaid(`Removed ${tag}`);
    // The box is disabled while the list is full, so wait for it to open again.
    requestAnimationFrame(() => input.current?.focus());
  };

  return (
    <div className="min-w-0">
      <label className="field-label" htmlFor={name}>Products &amp; services</label>
      {/* Includes text not yet turned into a tag, so saving never loses it. */}
      <input type="hidden" name={name} value={[...tags, text].join(",")} />
      {tags.length ? (
        <ul className="mb-2.5 flex flex-wrap gap-1.5" aria-label="Your products and services">
          {tags.map((t) => (
            <li key={t} className="chip !py-0 !pr-0">
              <span className="truncate">{t}</span>
              <button type="button" onClick={() => remove(t)} aria-label={`Remove ${t}`} className="grid h-9 w-9 shrink-0 place-items-center rounded-full hover:text-[var(--color-ink)]">
                <IconClose size={13} />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="flex gap-2">
        <input
          ref={input}
          id={name}
          type="text"
          className="field min-w-0 flex-1"
          value={text}
          disabled={full}
          enterKeyHint="done"
          autoComplete="off"
          placeholder={full ? "Remove one to add another" : tags.length ? "Add another" : "Space planning"}
          aria-describedby={`${name}-hint`}
          onChange={(e) => {
            const v = e.target.value;
            if (/[,\n]/.test(v)) add(v);
            else setText(v.slice(0, MAX_OFFERING_LENGTH));
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              if (text.trim()) add(text);
            } else if (e.key === "Backspace" && !text && tags.length) {
              remove(tags[tags.length - 1]);
            }
          }}
        />
        <button type="button" className="btn btn-ghost btn-sm shrink-0" disabled={full || !text.trim()} onClick={() => { add(text); input.current?.focus(); }}>Add</button>
      </div>
      <p id={`${name}-hint`} className="mt-1.5 text-xs text-[var(--color-subtle)]">
        {tags.length} of {MAX_OFFERINGS} added. Press Enter or Add after each one, up to {MAX_OFFERING_LENGTH} characters.
      </p>
      <span className="sr-only" aria-live="polite">{said}</span>
    </div>
  );
}
