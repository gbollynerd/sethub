/* Profile page customisation: covers, sections and featured items. */

export const COVERS = [
  { key: "brand", name: "SetHub", css: "linear-gradient(135deg,var(--color-brand-deep),var(--color-brand))" },
  { key: "adire", name: "Adire", css: "repeating-linear-gradient(45deg,#1d3f8a 0 14px,#24499e 14px 28px)" },
  { key: "sunset", name: "Sunset", css: "linear-gradient(160deg,#ffb347,#ff5f6d)" },
  { key: "ocean", name: "Ocean", css: "linear-gradient(140deg,#0b4f6c,#20a4c3)" },
  { key: "gold", name: "Gold", css: "linear-gradient(140deg,#7a5418,#e3b04b)" },
  { key: "plum", name: "Plum", css: "linear-gradient(140deg,#3b0764,#a855f7)" },
  { key: "forest", name: "Forest", css: "linear-gradient(140deg,#064e3b,#10b981)" },
  { key: "night", name: "Night", css: "radial-gradient(circle at 80% 20%,#3b3f6b,#141529 70%)" },
] as const;

export type CoverKey = (typeof COVERS)[number]["key"];

/** Background for a profile cover. A photo wins when one is set. */
export function coverBackground(style: string | null | undefined, url: string | null | undefined) {
  if (style === "photo" && url) return `center / cover no-repeat url("${url.replace(/"/g, "%22")}")`;
  return (COVERS.find((c) => c.key === style) ?? COVERS[0]).css;
}

/** Sections a member can reorder or hide. The header and Featured stay at the top. */
export const SECTIONS = [
  { key: "cards", label: "Cards & wishes" },
  { key: "school", label: "At school" },
  { key: "today", label: "Today (work and location)" },
  { key: "business", label: "Business" },
  { key: "committees", label: "Committees" },
] as const;

export type SectionKey = (typeof SECTIONS)[number]["key"];

export interface ProfileLayout {
  order?: string[];
  hidden?: string[];
}

/** The member's sections in their chosen order, with anything new added at the end. */
export function orderedSections(layout: ProfileLayout | null | undefined): Array<{ key: SectionKey; label: string; hidden: boolean }> {
  const keys = SECTIONS.map((s) => s.key) as string[];
  const order = (layout?.order ?? []).filter((k) => keys.includes(k));
  const rest = keys.filter((k) => !order.includes(k));
  const hidden = new Set(layout?.hidden ?? []);
  return [...order, ...rest].map((k) => ({
    key: k as SectionKey,
    label: SECTIONS.find((s) => s.key === k)!.label,
    hidden: hidden.has(k),
  }));
}

export interface Featured {
  kind: "business" | "project" | "photo";
  id: string;
}
