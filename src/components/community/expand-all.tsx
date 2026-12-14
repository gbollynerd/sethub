"use client";

import { useState } from "react";

/** "Expand all / Collapse all" for a list of <details> rows inside #target. */
export function ExpandAll({ target }: { target: string }) {
  const [open, setOpen] = useState(false);
  const toggle = () => {
    const next = !open;
    document.querySelectorAll<HTMLDetailsElement>(`#${target} details`).forEach((d) => (d.open = next));
    setOpen(next);
  };
  return (
    <button type="button" onClick={toggle} className="btn btn-quiet btn-sm shrink-0" aria-controls={target}>
      {open ? "Collapse all" : "Expand all"}
    </button>
  );
}
