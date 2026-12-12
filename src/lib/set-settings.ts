/**
 * Per-set automation settings, celebration dates and message templates.
 * Stored in sets.settings (jsonb) so no schema change is needed.
 */

export interface CelebrationDate {
  id: string;
  title: string;
  month: number; // 1-12
  day: number; // 1-31
  note?: string;
}

export interface MessageTemplate {
  id: string;
  title: string;
  body: string;
  kind: "announcement" | "card" | "welcome";
}

export interface SetAutomations {
  birthdayShoutouts: boolean;
  welcomeNewMembers: boolean;
  welcomeTemplateId: string;
  celebrationReminders: boolean;
}

export interface MemberInvites {
  /** Members may share the approved link below. */
  enabled: boolean;
  /** Which invite members share. */
  inviteId: string | null;
  /** Show an "invite your classmates" card once after each sign-in. */
  promptOnLogin: boolean;
}

export interface SetSettings {
  memberInvites: MemberInvites;
  /** Link to the class WhatsApp group (https://chat.whatsapp.com/…) */
  whatsappGroupUrl: string;
  automations: SetAutomations;
  celebrations: CelebrationDate[];
  templates: MessageTemplate[];
  guidelines: string;
}

export const DEFAULT_TEMPLATES: MessageTemplate[] = [
  {
    id: "welcome",
    kind: "welcome",
    title: "Welcome a new member",
    body: "Everyone, please welcome {name} to {set}! 🎉 Say hi, and {first}, do update your profile so classmates can find you.",
  },
  {
    id: "agm",
    kind: "announcement",
    title: "AGM notice",
    body: "Dear members,\n\nOur Annual General Meeting holds on {date} at {time}, {venue}.\n\nAgenda:\n1. Welcome address\n2. Financial report\n3. Projects update\n4. Any other business\n\nYour attendance matters. Kindly confirm on the event page.",
  },
  {
    id: "dues",
    kind: "announcement",
    title: "Dues reminder",
    body: "Hello {set}! A friendly reminder that this year's dues are open. You can pay and upload proof under Finances → Dues & payments. Thank you for keeping our projects going.",
  },
  {
    id: "condolence",
    kind: "announcement",
    title: "Condolence notice",
    body: "With heavy hearts, we share that our classmate {name} has lost a loved one. Please keep the family in your thoughts and prayers. Details of how to support will follow.",
  },
  {
    id: "congrats",
    kind: "announcement",
    title: "Celebrating a classmate",
    body: "Congratulations to {name} on {occasion}! 🎉 Please join us in celebrating — send a card from their profile.",
  },
  {
    id: "birthday-card",
    kind: "card",
    title: "Birthday wish",
    body: "Happy birthday, {first}! Wishing you good health, joy and many more years. Proud to be your classmate. 🎂",
  },
];

export const DEFAULT_SETTINGS: SetSettings = {
  memberInvites: { enabled: false, inviteId: null, promptOnLogin: false },
  whatsappGroupUrl: "",
  automations: {
    birthdayShoutouts: true,
    welcomeNewMembers: true,
    welcomeTemplateId: "welcome",
    celebrationReminders: true,
  },
  celebrations: [],
  templates: DEFAULT_TEMPLATES,
  guidelines:
    "Be kind. Keep it about the set. No political or religious campaigning, no unsolicited adverts, and never share a classmate's number or photos without asking.",
};

export function readSettings(raw: unknown): SetSettings {
  const s = (raw && typeof raw === "object" ? raw : {}) as Partial<SetSettings>;
  const wa = typeof s.whatsappGroupUrl === "string" ? s.whatsappGroupUrl.trim() : "";
  const mi = (s.memberInvites ?? {}) as Partial<MemberInvites>;
  return {
    memberInvites: {
      enabled: Boolean(mi.enabled),
      inviteId: typeof mi.inviteId === "string" && mi.inviteId ? mi.inviteId : null,
      promptOnLogin: Boolean(mi.promptOnLogin),
    },
    // Only ever link out to WhatsApp itself.
    whatsappGroupUrl: /^https:\/\/(chat\.whatsapp\.com|wa\.me|whatsapp\.com)\//i.test(wa) ? wa : "",
    automations: { ...DEFAULT_SETTINGS.automations, ...(s.automations ?? {}) },
    celebrations: Array.isArray(s.celebrations) ? s.celebrations : [],
    templates: Array.isArray(s.templates) && s.templates.length ? s.templates : DEFAULT_TEMPLATES,
    guidelines: typeof s.guidelines === "string" ? s.guidelines : DEFAULT_SETTINGS.guidelines,
  };
}

/** Fill {placeholders}; unknown ones are left visible so the author notices. */
export function fillTemplate(body: string, vars: Record<string, string | null | undefined>) {
  return body.replace(/\{(\w+)\}/g, (m, k: string) => (vars[k] ? String(vars[k]) : m));
}

/** Days from today (in Lagos) until the next month/day; 0 = today. */
export function daysUntil(month: number, day: number, now = new Date()) {
  const lagos = new Date(now.toLocaleString("en-US", { timeZone: "Africa/Lagos" }));
  const today = new Date(lagos.getFullYear(), lagos.getMonth(), lagos.getDate());
  let next = new Date(today.getFullYear(), month - 1, day);
  if (next < today) next = new Date(today.getFullYear() + 1, month - 1, day);
  return Math.round((next.getTime() - today.getTime()) / 86400000);
}

export function countdownLabel(days: number) {
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  if (days < 7) return `In ${days} days`;
  if (days < 14) return "Next week";
  return `In ${days} days`;
}

/** Whether members can see previous EXCO administrations (default: yes). */
export function excoHistoryVisible(raw: unknown) {
  const s = (raw && typeof raw === "object" ? raw : {}) as { excoHistory?: { visible?: unknown } };
  return s.excoHistory?.visible !== false;
}

/** "2014", "2014 – 2016" or "2014 – present" from term dates (YYYY-MM-DD). */
export function termYears(startsOn: string | null, endsOn: string | null, isCurrent = false) {
  const a = startsOn ? startsOn.slice(0, 4) : "";
  const b = endsOn ? endsOn.slice(0, 4) : "";
  if (!a) return b;
  if (b && b !== a) return `${a} – ${b}`;
  if (!b && isCurrent) return `${a} – present`;
  return a;
}
