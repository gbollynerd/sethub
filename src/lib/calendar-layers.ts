/** Calendar layers each member can show/hide and recolour. Stored in set_memberships.calendar_prefs. */

export const LAYERS = [
  { key: "event", label: "Events", color: "#0898A0", icon: "calendar" },
  { key: "birthday", label: "Birthdays", color: "#E0457B", icon: "heart" },
  { key: "celebration", label: "Set celebrations", color: "#D9A21B", icon: "sparkle" },
  { key: "election", label: "Elections", color: "#6E4BD8", icon: "vote" },
  { key: "poll", label: "Polls", color: "#1E88E5", icon: "poll" },
  { key: "quiz", label: "Quizzes & trivia", color: "#F28C28", icon: "quiz" },
  { key: "dues", label: "Dues deadlines", color: "#0F9D74", icon: "wallet" },
  { key: "project_milestone", label: "Project milestones", color: "#5F6B7A", icon: "project" },
] as const;

export type LayerKey = (typeof LAYERS)[number]["key"];
export type LayerPrefs = Record<string, { on: boolean; color: string }>;

export function readLayerPrefs(raw: unknown): LayerPrefs {
  const layers = ((raw && typeof raw === "object" ? (raw as { layers?: unknown }).layers : null) ?? {}) as Record<
    string,
    { on?: unknown; color?: unknown }
  >;
  const out: LayerPrefs = {};
  for (const l of LAYERS) {
    const p = layers[l.key] ?? {};
    const color = typeof p.color === "string" && /^#[0-9a-f]{6}$/i.test(p.color) ? p.color : l.color;
    out[l.key] = { on: typeof p.on === "boolean" ? p.on : true, color };
  }
  return out;
}

export const layerLabel = (key: string) => LAYERS.find((l) => l.key === key)?.label ?? key;
