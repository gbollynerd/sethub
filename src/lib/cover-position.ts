/**
 * How a header photo sits in its frame: the focal point (x, y as % of the
 * photo) stays in view at every screen width, and zoom (1–3) crops in on it.
 * Stored as jsonb on events.cover_position and profiles.cover_position.
 */
export type CoverPosition = { x: number; y: number; zoom: number };

export const DEFAULT_POSITION: CoverPosition = { x: 50, y: 50, zoom: 1 };
export const MIN_ZOOM = 1;
export const MAX_ZOOM = 3;

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** Accepts anything (form text, jsonb) and returns a safe position. */
export function toPosition(value: unknown): CoverPosition {
  let v = value;
  if (typeof v === "string") {
    try {
      v = JSON.parse(v);
    } catch {
      return DEFAULT_POSITION;
    }
  }
  if (!v || typeof v !== "object") return DEFAULT_POSITION;
  const o = v as Record<string, unknown>;
  const num = (k: string, d: number) => (typeof o[k] === "number" && Number.isFinite(o[k]) ? (o[k] as number) : d);
  return {
    x: Math.round(clamp(num("x", 50), 0, 100) * 10) / 10,
    y: Math.round(clamp(num("y", 50), 0, 100) * 10) / 10,
    zoom: Math.round(clamp(num("zoom", 1), MIN_ZOOM, MAX_ZOOM) * 100) / 100,
  };
}

/** Inline style for the <img> inside a cover frame. */
export function coverImageStyle(p: CoverPosition) {
  return {
    objectFit: "cover" as const,
    objectPosition: `${p.x}% ${p.y}%`,
    transform: p.zoom !== 1 ? `scale(${p.zoom})` : undefined,
    transformOrigin: `${p.x}% ${p.y}%`,
  };
}

/**
 * Header shapes, so the editor previews exactly what each page shows.
 * Ratios are width / height at a typical phone and desktop width.
 */
export const COVER_FRAMES = {
  event: { phone: 2.05, desktop: 4.3, label: "event header" },
  profile: { phone: 2.8, desktop: 6.8, label: "profile cover" },
} as const;
export type CoverFrame = keyof typeof COVER_FRAMES;
