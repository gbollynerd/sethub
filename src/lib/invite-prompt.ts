const DAY = 86_400_000;
export const INVITE_PROMPT_DAYS = 30;

/**
 * Whether to show "Invite your classmates": at most once every 30 days per
 * person and set, on any device, and not on a new member's first day.
 */
export function invitePromptDue(shownAt: string | null, joinedAt: string | null, now = Date.now()): boolean {
  const joined = joinedAt ? Date.parse(joinedAt) : NaN;
  if (!Number.isNaN(joined) && now - joined < DAY) return false;
  const shown = shownAt ? Date.parse(shownAt) : NaN;
  return Number.isNaN(shown) || now - shown >= INVITE_PROMPT_DAYS * DAY;
}
