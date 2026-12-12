/**
 * The logo a set shows: its own or its school's, as the set chose. Falls back
 * to the other one, so a set never shows initials when either logo exists.
 * Mirrors app.set_logo() in the database.
 */
export function resolveSetLogo(
  choice: string | null | undefined,
  setLogo: string | null | undefined,
  schoolLogo: string | null | undefined,
): string | null {
  return choice === "set" ? setLogo || schoolLogo || null : schoolLogo || setLogo || null;
}
