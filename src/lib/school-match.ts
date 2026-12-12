/** Finds schools already in the directory that a suggestion might duplicate. */

export type SchoolLite = { id: string; name: string; city: string | null; state: string | null; type: string };

// Words in many school names, which say little about which school it is.
const COMMON = new Set([
  "the", "of", "and", "school", "schools", "secondary", "high", "grammar", "college", "university",
  "polytechnic", "institute", "institution", "academy", "federal", "state", "government", "govt", "gov",
  "community", "comprehensive", "model", "international", "technical", "technology", "education", "boys",
  "girls", "senior", "junior", "primary", "memorial", "royal", "st", "saint", "nigeria", "nigerian",
]);

const words = (s: string | null | undefined) =>
  (s ?? "")
    .toLowerCase()
    .replace(/['’]/g, "") // King's → kings
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 1);

/**
 * Ranks listed schools by how likely they are the same school: shared
 * distinctive words (e.g. "Mayflower", "Igbobi") count most; place names
 * only help; a name made only of common words must match almost entirely.
 */
export function similarSchools(name: string, city: string | null, schools: SchoolLite[], limit = 3) {
  const places = new Set(schools.flatMap((s) => [...words(s.city), ...words(s.state)]));
  const mine = new Set(words(name));
  const distinctive = new Set([...mine].filter((w) => !COMMON.has(w) && !places.has(w)));
  const myPlaces = new Set([...mine, ...words(city)].filter((w) => places.has(w)));

  return schools
    .map((s) => {
      const theirs = new Set(words(s.name));
      const shared = [...theirs].filter((w) => distinctive.has(w)).length;
      const overlap = [...theirs].filter((w) => mine.has(w)).length / Math.max(theirs.size, mine.size, 1);
      const samePlace = [...theirs, ...words(s.city), ...words(s.state)].some((w) => myPlaces.has(w));
      const likely = shared > 0 || overlap >= 0.75;
      return { school: s, likely, score: shared * 3 + overlap * 2 + (samePlace ? 1 : 0) };
    })
    .filter((m) => m.likely)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((m) => m.school);
}
