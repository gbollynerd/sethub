"use client";

import { confirmDialog } from "@/lib/confirm-dialog";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { ReorderList } from "@/components/reorder-list";
import { Alert } from "@/components/forms";
import { IconPin, IconTrash } from "@/components/icons";

interface LinkRow { id: string; title: string; is_pinned: boolean }

/** Admin panel under the links grid: put links in order, pin, delete. */
export function LinkManager({ links }: { links: LinkRow[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState(links);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const act = (fn: () => PromiseLike<{ error: { message: string } | null }>) =>
    start(async () => {
      setError(null);
      const { error: e } = await fn();
      if (e) setError(e.message);
      else router.refresh();
    });

  return (
    <div className="mb-8 rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-surface-2)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold">Arrange links</p>
          <p className="text-xs text-[var(--color-muted)]">Pinned links always come first; the rest follow this order.</p>
        </div>
        <button type="button" onClick={() => setOpen((v) => !v)} className="btn btn-ghost btn-sm">{open ? "Done" : "Arrange"}</button>
      </div>
      {open ? (
        <div className="mt-3">
          {error ? <div className="mb-2"><Alert tone="error">{error}</Alert></div> : null}
          <ReorderList
            items={items}
            getId={(l) => l.id}
            label="link"
            disabled={pending}
            onReorder={async (ids, next) => {
              setItems(next);
              const { error: e } = await createClient().rpc("reorder_items", { p_kind: "link", p_ids: ids });
              if (e) return e.message;
              router.refresh();
              return null;
            }}
            renderItem={(l, controls) => (
              <div className="flex items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--color-line)] bg-[var(--color-surface)] px-3 py-2">
                {controls}
                <span className="min-w-0 flex-1 truncate text-sm font-medium">{l.title}</span>
                <button
                  type="button" disabled={pending}
                  onClick={() => {
                    setItems((prev) => prev.map((x) => (x.id === l.id ? { ...x, is_pinned: !x.is_pinned } : x)));
                    act(() => createClient().from("useful_links").update({ is_pinned: !l.is_pinned }).eq("id", l.id));
                  }}
                  className={`btn btn-quiet btn-icon ${l.is_pinned ? "text-[var(--color-brand-dark)]" : "text-[var(--color-subtle)]"}`}
                  aria-label={l.is_pinned ? `Unpin ${l.title}` : `Pin ${l.title}`} aria-pressed={l.is_pinned}
                >
                  <IconPin size={15} />
                </button>
                <button
                  type="button" disabled={pending}
                  onClick={async () => {
                    if (!(await confirmDialog(`Delete “${l.title}”?`))) return;
                    setItems((prev) => prev.filter((x) => x.id !== l.id));
                    act(() => createClient().from("useful_links").delete().eq("id", l.id));
                  }}
                  className="btn btn-quiet btn-icon text-[var(--color-critical-ink)]" aria-label={`Delete ${l.title}`}
                >
                  <IconTrash size={15} />
                </button>
              </div>
            )}
          />
        </div>
      ) : null}
    </div>
  );
}
