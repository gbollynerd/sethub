"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { IconChevronDown, IconChevronUp, IconGrip } from "@/components/icons";

/**
 * A list whose rows an admin can put in order.
 *
 * - Desktop: drag a row by its grip.
 * - Phones (no HTML drag-and-drop on touch): the ↑ / ↓ buttons.
 * - Keyboard: focus the grip and press ↑ / ↓.
 *
 * The new order is applied immediately and handed to `onReorder`; if that
 * rejects (or returns an error message) the list snaps back.
 */
export function ReorderList<T>({
  items,
  getId,
  onReorder,
  renderItem,
  label,
  className = "space-y-2",
  itemClassName = "",
  disabled = false,
}: {
  items: T[];
  getId: (item: T) => string;
  /** Persist the new order. Return an error message to roll back. */
  onReorder: (ids: string[], next: T[]) => Promise<string | null | void> | string | null | void;
  /** `controls` is the grip + up/down cluster; place it inside the row. */
  renderItem: (item: T, controls: ReactNode, index: number) => ReactNode;
  /** Used in the accessible names, e.g. "house". */
  label: string;
  className?: string;
  itemClassName?: string;
  disabled?: boolean;
}) {
  const [order, setOrder] = useState(items);
  const [dragId, setDragId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const lastCommitted = useRef(items);

  // Follow the parent when it adds, removes or edits rows.
  useEffect(() => {
    setOrder(items);
    lastCommitted.current = items;
  }, [items]);

  const commit = async (next: T[]) => {
    const before = lastCommitted.current;
    if (next.map(getId).join() === before.map(getId).join()) return;
    setOrder(next);
    setSaving(true);
    setMessage(null);
    try {
      const err = await onReorder(next.map(getId), next);
      if (err) throw new Error(err);
      lastCommitted.current = next;
      setMessage("Order saved");
    } catch (e) {
      setOrder(before);
      setMessage(e instanceof Error ? e.message : "Could not save the new order.");
    } finally {
      setSaving(false);
    }
  };

  const move = (from: number, to: number) => {
    if (to < 0 || to >= order.length || from === to) return;
    const next = order.slice();
    const [row] = next.splice(from, 1);
    next.splice(to, 0, row);
    void commit(next);
  };

  const dropOn = (targetId: string) => {
    if (!dragId || dragId === targetId) return;
    move(order.findIndex((x) => getId(x) === dragId), order.findIndex((x) => getId(x) === targetId));
  };

  const locked = disabled || saving;

  return (
    <div>
      <ul className={className} aria-busy={saving}>
        {order.map((item, i) => {
          const id = getId(item);
          const controls = (
            <span className="flex shrink-0 items-center gap-0.5" data-reorder-controls>
              <button
                type="button"
                draggable={!locked}
                onDragStart={(e) => {
                  setDragId(id);
                  e.dataTransfer.effectAllowed = "move";
                  e.dataTransfer.setData("text/plain", id);
                  const row = (e.currentTarget as HTMLElement).closest("li");
                  if (row) e.dataTransfer.setDragImage(row, 24, 24);
                }}
                onDragEnd={() => { setDragId(null); setOverId(null); }}
                onKeyDown={(e) => {
                  if (e.key === "ArrowUp") { e.preventDefault(); move(i, i - 1); }
                  if (e.key === "ArrowDown") { e.preventDefault(); move(i, i + 1); }
                }}
                disabled={locked}
                className="hidden h-8 w-6 cursor-grab place-items-center rounded-[var(--radius-xs)] text-[var(--color-subtle)] transition hover:text-[var(--color-ink)] active:cursor-grabbing disabled:cursor-default disabled:opacity-40 sm:grid"
                aria-label={`Move ${label} ${i + 1} of ${order.length} — use the arrow keys`}
                title="Drag to reorder"
              >
                <IconGrip size={16} />
              </button>
              <span className="reorder-steps flex flex-col">
                <button
                  type="button" onClick={() => move(i, i - 1)} disabled={locked || i === 0}
                  className="reorder-step grid h-[1.05rem] w-7 place-items-center rounded-[var(--radius-xs)] text-[var(--color-muted)] transition hover:bg-[var(--color-surface-2)] hover:text-[var(--color-ink)] disabled:opacity-25"
                  aria-label={`Move ${label} up`}
                >
                  <IconChevronUp size={14} />
                </button>
                <button
                  type="button" onClick={() => move(i, i + 1)} disabled={locked || i === order.length - 1}
                  className="reorder-step grid h-[1.05rem] w-7 place-items-center rounded-[var(--radius-xs)] text-[var(--color-muted)] transition hover:bg-[var(--color-surface-2)] hover:text-[var(--color-ink)] disabled:opacity-25"
                  aria-label={`Move ${label} down`}
                >
                  <IconChevronDown size={14} />
                </button>
              </span>
            </span>
          );
          return (
            <li
              key={id}
              onDragOver={(e) => {
                if (!dragId) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = "move";
                if (overId !== id) setOverId(id);
              }}
              onDragLeave={() => setOverId((cur) => (cur === id ? null : cur))}
              onDrop={(e) => { e.preventDefault(); dropOn(id); setDragId(null); setOverId(null); }}
              className={`${itemClassName} transition ${dragId === id ? "opacity-40" : ""} ${
                overId === id && dragId !== id ? "ring-2 ring-[var(--color-brand)] ring-offset-2 ring-offset-[var(--color-canvas)]" : ""
              }`}
            >
              {renderItem(item, controls, i)}
            </li>
          );
        })}
      </ul>
      <p className="mt-1.5 min-h-[1rem] text-xs text-[var(--color-subtle)]" aria-live="polite">
        {saving ? "Saving order…" : message}
      </p>
    </div>
  );
}
