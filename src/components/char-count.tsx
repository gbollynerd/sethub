/** "120/300" under a text box. Turns amber near the limit and red at it. */
export function CharCount({ length, max, id, quiet }: { length: number; max: number; id?: string; quiet?: boolean }) {
  const left = max - length;
  const near = left <= Math.max(10, Math.round(max * 0.1));
  // One-line boxes only mention the limit when it's about to matter.
  if (quiet && !near) return null;
  const tone = left <= 0
    ? "font-semibold text-[var(--color-critical-ink)]"
    : near ? "font-medium text-[var(--color-caution-ink)]" : "text-[var(--color-subtle)]";
  return (
    <p id={id} className={`mt-1 text-right text-xs tabular ${tone}`}>
      {length}/{max}
      {left < 0 ? ` · ${-left} too many, please shorten it` : left === 0 ? " · that's the limit" : ""}
    </p>
  );
}
