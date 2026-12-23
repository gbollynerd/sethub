import { isEmail, safeHttpUrl } from "@/lib/validate";

/**
 * The industries a business can be listed under. Kept broad on purpose: one
 * business often does several things, and its products and services say which.
 */
export const BUSINESS_CATEGORIES = [
  "Technology",
  "Creative & media",
  "Food & hospitality",
  "Events & travel",
  "Fashion & beauty",
  "Health & wellness",
  "Education & training",
  "Business & professional services",
  "Finance",
  "Property & construction",
  "Home & repairs",
  "Vehicles, transport & logistics",
  "Agriculture & industry",
  "Retail & trade",
  "Community & faith",
  "Other",
];

export const isBusinessCategory = (v: string) => BUSINESS_CATEGORIES.includes(v);

/** The categories in use, in list order, then any older free-typed ones. */
export function usedCategories(values: string[]) {
  const used = new Set(values);
  return [...BUSINESS_CATEGORIES.filter((c) => used.has(c)), ...[...used].filter((c) => !isBusinessCategory(c)).sort()]
    .map((c) => ({ value: c, label: c }));
}

export const NIGERIAN_STATES = [
  "Abia", "Adamawa", "Akwa Ibom", "Anambra", "Bauchi", "Bayelsa", "Benue", "Borno", "Cross River", "Delta", "Ebonyi", "Edo",
  "Ekiti", "Enugu", "FCT Abuja", "Gombe", "Imo", "Jigawa", "Kaduna", "Kano", "Katsina", "Kebbi", "Kogi", "Kwara", "Lagos",
  "Nasarawa", "Niger", "Ogun", "Ondo", "Osun", "Oyo", "Plateau", "Rivers", "Sokoto", "Taraba", "Yobe", "Zamfara",
];

export const MAX_OFFERINGS = 5;
/** Tags shown on a directory card; the rest are on the owner's profile. */
export const CARD_OFFERINGS = 3;
export const MAX_OFFERING_LENGTH = 28;

/** Tags from comma-separated text: trimmed, no repeats, within the limits. */
export function parseOfferings(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of text.split(/[,\n]/)) {
    const tag = raw.replace(/\s+/g, " ").trim().slice(0, MAX_OFFERING_LENGTH).trim();
    if (!tag || seen.has(tag.toLowerCase())) continue;
    seen.add(tag.toLowerCase());
    out.push(tag);
    if (out.length === MAX_OFFERINGS) break;
  }
  return out;
}

/** "@name", "name" or a profile link → "name". Null when it isn't an Instagram name. */
export function instagramHandle(v: string | null | undefined): string | null {
  const raw = (v ?? "").trim();
  if (!raw) return null;
  const fromLink = raw.match(/^(?:https?:\/\/)?(?:www\.|m\.)?instagram\.com\/([^/?#]+)/i);
  const name = (fromLink ? fromLink[1] : raw).replace(/^@/, "");
  return /^[a-z0-9._]{1,30}$/i.test(name) ? name : null;
}

/** A link on linkedin.com, or null. */
export function linkedinUrl(v: string | null | undefined): string | null {
  const url = safeHttpUrl(v);
  if (!url) return null;
  const { hostname, pathname } = new URL(url);
  return /(^|\.)linkedin\.com$/i.test(hostname) && pathname.length > 1 ? url : null;
}

export type BusinessContact = {
  name: string;
  whatsapp?: string | null;
  instagram?: string | null;
  linkedin?: string | null;
  website?: string | null;
  email?: string | null;
};
export type ContactKind = "whatsapp" | "instagram" | "linkedin" | "website" | "email";

/** The ways to reach a business that it filled in, ready to link. */
export function contactLinks(b: BusinessContact): Array<{ kind: ContactKind; label: string; href: string }> {
  const digits = (b.whatsapp ?? "").replace(/\D/g, "");
  const insta = instagramHandle(b.instagram);
  const linkedin = linkedinUrl(b.linkedin);
  const website = safeHttpUrl(b.website);
  const email = (b.email ?? "").trim();
  return [
    digits.length >= 8 ? { kind: "whatsapp" as const, label: "WhatsApp", href: `https://wa.me/${digits}` } : null,
    insta ? { kind: "instagram" as const, label: "Instagram", href: `https://www.instagram.com/${insta}/` } : null,
    linkedin ? { kind: "linkedin" as const, label: "LinkedIn", href: linkedin } : null,
    website ? { kind: "website" as const, label: "Website", href: website } : null,
    email && isEmail(email) ? { kind: "email" as const, label: "Email", href: `mailto:${encodeURIComponent(email).replace("%40", "@")}` } : null,
  ].filter((x) => x !== null);
}

type Placed = { city?: string | null; state?: string | null; country?: string | null };
const tidy = (v: string | null | undefined) => {
  const t = (v ?? "").replace(/\s+/g, " ").trim();
  // "lagos" reads as "Lagos"; anything with its own capitals is left alone.
  return t === t.toLowerCase() ? t.replace(/(^|[\s-])\p{L}/gu, (c) => c.toUpperCase()) : t;
};
const key = (v: string | null | undefined) => tidy(v).toLowerCase();

/** "Ikeja, Lagos"; the country is added when it isn't Nigeria. */
export function placeLabel(b: Placed) {
  const parts = [tidy(b.city), tidy(b.state)].filter((x, i, a) => x && a.findIndex((y) => key(y) === key(x)) === i);
  const country = tidy(b.country);
  if (parts.length && country && key(country) !== "nigeria") parts.push(country);
  return parts.join(", ");
}

/** Places businesses are in, for the location filter. Different capitals count as one place. */
export function locationOptions(list: Placed[]) {
  const collect = (field: keyof Placed) => {
    const found = new Map<string, string>();
    // A country alone isn't a location the owner chose: it is filled in by default.
    for (const b of list) if (tidy(b[field]) && (field !== "country" || placeLabel(b)) && !found.has(key(b[field]))) found.set(key(b[field]), tidy(b[field]));
    return [...found].sort((a, b) => a[1].localeCompare(b[1])).map(([k, label]) => ({ value: `${field}:${k}`, label }));
  };
  const countries = collect("country");
  return [
    { label: "State", options: collect("state") },
    { label: "City", options: collect("city") },
    { label: "Country", options: countries.length > 1 ? countries : [] },
  ].filter((g) => g.options.length);
}

export function inLocation(b: Placed, filter: string) {
  const at = filter.indexOf(":");
  const field = filter.slice(0, at);
  if (field !== "city" && field !== "state" && field !== "country") return true;
  return key(b[field]) === filter.slice(at + 1);
}

