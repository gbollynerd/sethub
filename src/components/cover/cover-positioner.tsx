"use client";

import { useRef } from "react";
import {
  COVER_FRAMES,
  DEFAULT_POSITION,
  MAX_ZOOM,
  MIN_ZOOM,
  coverImageStyle,
  type CoverFrame,
  type CoverPosition,
} from "@/lib/cover-position";

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const round = (p: CoverPosition): CoverPosition => ({
  x: Math.round(p.x * 10) / 10,
  y: Math.round(p.y * 10) / 10,
  zoom: Math.round(p.zoom * 100) / 100,
});

/**
 * Position, zoom and crop a header photo. Drag the photo (mouse or touch),
 * use the zoom slider, or the keyboard: arrows move, +/- zoom, 0 resets.
 * Shows the result in both the computer and phone shapes of that header.
 */
export function CoverPositioner({
  url,
  frame,
  value,
  onChange,
}: {
  url: string;
  frame: CoverFrame;
  value: CoverPosition;
  onChange: (next: CoverPosition) => void;
}) {
  const shape = COVER_FRAMES[frame];
  const drag = useRef<{ x: number; y: number; start: CoverPosition; w: number; h: number } | null>(null);

  const set = (next: Partial<CoverPosition>) =>
    onChange(
      round({
        x: clamp(next.x ?? value.x, 0, 100),
        y: clamp(next.y ?? value.y, 0, 100),
        zoom: clamp(next.zoom ?? value.zoom, MIN_ZOOM, MAX_ZOOM),
      }),
    );

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault(); // no text selection while dragging
    e.currentTarget.focus();
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, start: value, w: r.width, h: r.height };
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    // Dragging the photo right reveals more of its left side.
    set({
      x: d.start.x - ((e.clientX - d.x) / d.w) * (100 / d.start.zoom),
      y: d.start.y - ((e.clientY - d.y) / d.h) * (100 / d.start.zoom),
    });
  };
  const endDrag = () => {
    drag.current = null;
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 10 : 2;
    const map: Record<string, () => void> = {
      ArrowLeft: () => set({ x: value.x - step }),
      ArrowRight: () => set({ x: value.x + step }),
      ArrowUp: () => set({ y: value.y - step }),
      ArrowDown: () => set({ y: value.y + step }),
      "+": () => set({ zoom: value.zoom + 0.1 }),
      "=": () => set({ zoom: value.zoom + 0.1 }),
      "-": () => set({ zoom: value.zoom - 0.1 }),
      "0": () => onChange(DEFAULT_POSITION),
    };
    const fn = map[e.key];
    if (fn) {
      e.preventDefault();
      fn();
    }
  };

  // A render function, not a component: a component defined here would be
  // remounted on every change and lose the drag.
  const renderFrame = (ratio: number, label: string, className = "") => (
    <figure key={label} className={`min-w-0 ${className}`}>
      <div
        role="group"
        tabIndex={0}
        aria-label={`${label}. Drag the photo to position it. Arrow keys move it, plus and minus zoom, 0 resets.`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onKeyDown={onKeyDown}
        className="relative w-full cursor-grab touch-none select-none overflow-hidden rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-surface-2)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-brand)] active:cursor-grabbing"
        style={{ aspectRatio: String(ratio) }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={url}
          alt=""
          draggable={false}
          className="pointer-events-none absolute inset-0 h-full w-full select-none"
          style={coverImageStyle(value)}
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 grid place-items-center opacity-0 transition-opacity [div:hover>&]:opacity-100"
        >
          <span className="rounded-full bg-black/55 px-2.5 py-1 text-[0.7rem] font-semibold text-white">Drag to move</span>
        </span>
      </div>
      <figcaption className="mt-1.5 text-xs text-[var(--color-subtle)]">{label}</figcaption>
    </figure>
  );

  return (
    <div className="space-y-3" data-testid="cover-positioner">
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_11rem] sm:items-start">
        {renderFrame(shape.desktop, "On computers")}
        {renderFrame(shape.phone, "On phones", "max-w-[20rem]")}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn btn-ghost btn-icon btn-sm" aria-label="Zoom out"
          disabled={value.zoom <= MIN_ZOOM} onClick={() => set({ zoom: value.zoom - 0.1 })}>
          <span aria-hidden="true" className="text-lg leading-none">−</span>
        </button>
        <label className="flex min-w-[9rem] flex-1 items-center gap-2 text-sm">
          <span className="sr-only">Zoom</span>
          <input
            type="range"
            min={MIN_ZOOM}
            max={MAX_ZOOM}
            step={0.01}
            value={value.zoom}
            onChange={(e) => set({ zoom: Number(e.target.value) })}
            aria-valuetext={`${Math.round(value.zoom * 100)}%`}
            className="h-2 w-full cursor-pointer accent-[var(--color-brand)]"
          />
        </label>
        <button type="button" className="btn btn-ghost btn-icon btn-sm" aria-label="Zoom in"
          disabled={value.zoom >= MAX_ZOOM} onClick={() => set({ zoom: value.zoom + 0.1 })}>
          <span aria-hidden="true" className="text-lg leading-none">+</span>
        </button>
        <span className="tabular w-12 text-right text-xs text-[var(--color-muted)]" aria-hidden="true">
          {Math.round(value.zoom * 100)}%
        </span>
        <button type="button" className="btn btn-quiet btn-sm" onClick={() => onChange(DEFAULT_POSITION)}>
          Reset
        </button>
      </div>
      <p className="text-xs text-[var(--color-subtle)]">
        Drag the photo to choose what stays in view, and zoom to crop in. The part you centre stays visible on every screen size.
      </p>
    </div>
  );
}
