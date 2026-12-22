import { createHash } from "node:crypto";

/**
 * Checks a new password against Have I Been Pwned's list of leaked passwords.
 * Only the first five characters of its SHA-1 hash leave the server, so neither
 * the password nor its full hash is shared. If the service is slow or down,
 * sign-up carries on.
 */
export async function leakedPasswordProblem(password: string): Promise<string | null> {
  try {
    const hash = createHash("sha1").update(password).digest("hex").toUpperCase();
    const res = await fetch(`https://api.pwnedpasswords.com/range/${hash.slice(0, 5)}`, {
      headers: { "Add-Padding": "true" },
      signal: AbortSignal.timeout(2500),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const suffix = hash.slice(5);
    const hit = (await res.text()).split("\n").some((line) => {
      const [s, count] = line.trim().split(":");
      return s === suffix && Number(count) > 0;
    });
    return hit ? "This password has appeared in a data leak, so it's easy to guess. Choose a different one." : null;
  } catch {
    return null;
  }
}
