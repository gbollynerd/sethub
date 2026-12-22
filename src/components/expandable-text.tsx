"use client";

import { useEffect, useId, useRef, useState } from "react";

/** Text someone wrote, with their paragraphs kept. Long text is cut to a few lines with "Read more". */
export function ExpandableText({ text, className = "" }: { text: string; className?: string }) {
  const id = useId();
  const ref = useRef<HTMLParagraphElement>(null);
  const [open, setOpen] = useState(false);
  const [long, setLong] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || open) return;
    const measure = () => setLong(el.scrollHeight > el.clientHeight + 1);
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, [open, text]);

  return (
    <div className={className}>
      <p ref={ref} id={id} className={`whitespace-pre-line break-words leading-relaxed ${open ? "" : "line-clamp-6"}`}>
        {text.replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n").trim()}
      </p>
      {long ? (
        <button
          type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-controls={id}
          className="-mx-2 mt-0.5 inline-flex min-h-11 items-center rounded-full px-2 text-sm font-semibold text-[var(--color-brand-dark)] hover:underline"
        >
          {open ? "Show less" : "Read more"}
        </button>
      ) : null}
    </div>
  );
}
