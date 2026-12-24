/**
 * GDPR / ePrivacy cookie consent.
 *
 * Categories:
 *  - necessary   always on: sign-in cookies, the "keep me signed in" choice,
 *                and this consent record. No consent needed (ePrivacy art. 5(3)).
 *  - preferences opt-in: small conveniences stored on the device — sidebar
 *                layout, dismissed prompts, where "← Settings" returns to.
 *  - analytics   not used today. Kept in the record so adding analytics later
 *                means asking again (bumping CONSENT_VERSION).
 *
 * The record lives in a first-party cookie for 6 months, then we ask again.
 */
export const CONSENT_COOKIE = "sethub_consent";
export const CONSENT_VERSION = 1;
export const CONSENT_MAX_AGE = 182 * 24 * 60 * 60;
export const CONSENT_EVENT = "sethub:consent-changed";
export const OPEN_SETTINGS_EVENT = "sethub:open-cookie-settings";

export interface Consent {
  v: number;
  preferences: boolean;
  analytics: boolean;
  /** ISO time the choice was made — kept as the record of consent. */
  at: string;
}

/** Device storage keys that only exist with "preferences" consent. */
export const PREFERENCE_KEYS = [
  "sethub-sidebar-collapsed",
  "sethub-install-dismissed-at",
  "sethub-notify-asked-at",
  "sh-cards-opened",
];
export const PREFERENCE_PREFIXES: string[] = ["sethub-invite-prompt:" /* legacy key, still cleared */, "sh-cardwall-"];
export const PREFERENCE_SESSION_KEYS = ["sethub-settings-return"];

export function readConsent(): Consent | null {
  if (typeof document === "undefined") return null;
  const raw = document.cookie.split(/;\s*/).find((c) => c.startsWith(`${CONSENT_COOKIE}=`));
  if (!raw) return null;
  try {
    const parsed = JSON.parse(decodeURIComponent(raw.slice(CONSENT_COOKIE.length + 1))) as Consent;
    return parsed.v === CONSENT_VERSION ? parsed : null;
  } catch {
    return null;
  }
}

export function saveConsent(choice: { preferences: boolean; analytics?: boolean }): Consent {
  const consent: Consent = {
    v: CONSENT_VERSION,
    preferences: Boolean(choice.preferences),
    analytics: Boolean(choice.analytics),
    at: new Date().toISOString(),
  };
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${CONSENT_COOKIE}=${encodeURIComponent(JSON.stringify(consent))}; Path=/; Max-Age=${CONSENT_MAX_AGE}; SameSite=Lax${secure}`;
  if (!consent.preferences) clearPreferenceStorage();
  window.dispatchEvent(new CustomEvent(CONSENT_EVENT, { detail: consent }));
  return consent;
}

export function hasPreferenceConsent() {
  return readConsent()?.preferences === true;
}

export function openCookieSettings() {
  window.dispatchEvent(new Event(OPEN_SETTINGS_EVENT));
}

function clearPreferenceStorage() {
  try {
    for (const k of PREFERENCE_KEYS) window.localStorage.removeItem(k);
    for (let i = window.localStorage.length - 1; i >= 0; i--) {
      const k = window.localStorage.key(i);
      if (k && PREFERENCE_PREFIXES.some((p) => k.startsWith(p))) window.localStorage.removeItem(k);
    }
    for (const k of PREFERENCE_SESSION_KEYS) window.sessionStorage.removeItem(k);
  } catch {
    /* storage unavailable */
  }
}

/**
 * localStorage/sessionStorage that only touches the device with preferences
 * consent. Without it, values live in memory for this page view only.
 */
const memory = new Map<string, string>();
function store(kind: "local" | "session") {
  return {
    get(key: string): string | null {
      if (!hasPreferenceConsent()) return memory.get(`${kind}:${key}`) ?? null;
      try {
        return (kind === "local" ? window.localStorage : window.sessionStorage).getItem(key);
      } catch {
        return memory.get(`${kind}:${key}`) ?? null;
      }
    },
    set(key: string, value: string) {
      memory.set(`${kind}:${key}`, value);
      if (!hasPreferenceConsent()) return;
      try {
        (kind === "local" ? window.localStorage : window.sessionStorage).setItem(key, value);
      } catch {
        /* storage unavailable */
      }
    },
  };
}
export const prefLocal = store("local");
export const prefSession = store("session");
