/**
 * Phone numbers with their country code.
 *
 * Every number is stored in international (E.164) form, e.g. +2348031234567,
 * so WhatsApp links (wa.me/2348031234567), calls and reminders reach the right
 * person wherever they live. People type the number the way they know it
 * (0803 123 4567, (470) 457-0742, 07700 900123) and pick their country;
 * this turns that into the full number. Works on the server and in the browser.
 */

/** ISO country → international calling code. */
export const DIAL_CODES: Record<string, string> = {
  AF: "93", AL: "355", DZ: "213", AD: "376", AO: "244", AG: "1", AR: "54", AM: "374", AU: "61", AT: "43",
  AZ: "994", BS: "1", BH: "973", BD: "880", BB: "1", BY: "375", BE: "32", BZ: "501", BJ: "229", BT: "975",
  BO: "591", BA: "387", BW: "267", BR: "55", BN: "673", BG: "359", BF: "226", BI: "257", CV: "238", KH: "855",
  CM: "237", CA: "1", CF: "236", TD: "235", CL: "56", CN: "86", CO: "57", KM: "269", CG: "242", CD: "243",
  CR: "506", CI: "225", HR: "385", CU: "53", CY: "357", CZ: "420", DK: "45", DJ: "253", DM: "1", DO: "1",
  EC: "593", EG: "20", SV: "503", GQ: "240", ER: "291", EE: "372", SZ: "268", ET: "251", FJ: "679", FI: "358",
  FR: "33", GA: "241", GM: "220", GE: "995", DE: "49", GH: "233", GR: "30", GD: "1", GT: "502", GN: "224",
  GW: "245", GY: "592", HT: "509", HN: "504", HU: "36", IS: "354", IN: "91", ID: "62", IR: "98", IQ: "964",
  IE: "353", IL: "972", IT: "39", JM: "1", JP: "81", JO: "962", KZ: "7", KE: "254", KI: "686", KW: "965",
  KG: "996", LA: "856", LV: "371", LB: "961", LS: "266", LR: "231", LY: "218", LI: "423", LT: "370", LU: "352",
  MG: "261", MW: "265", MY: "60", MV: "960", ML: "223", MT: "356", MH: "692", MR: "222", MU: "230", MX: "52",
  FM: "691", MD: "373", MC: "377", MN: "976", ME: "382", MA: "212", MZ: "258", MM: "95", NA: "264", NR: "674",
  NP: "977", NL: "31", NZ: "64", NI: "505", NE: "227", NG: "234", KP: "850", MK: "389", NO: "47", OM: "968",
  PK: "92", PW: "680", PS: "970", PA: "507", PG: "675", PY: "595", PE: "51", PH: "63", PL: "48", PT: "351",
  QA: "974", RO: "40", RU: "7", RW: "250", KN: "1", LC: "1", VC: "1", WS: "685", SM: "378", ST: "239",
  SA: "966", SN: "221", RS: "381", SC: "248", SL: "232", SG: "65", SK: "421", SI: "386", SB: "677", SO: "252",
  ZA: "27", KR: "82", SS: "211", ES: "34", LK: "94", SD: "249", SR: "597", SE: "46", CH: "41", SY: "963",
  TW: "886", TJ: "992", TZ: "255", TH: "66", TL: "670", TG: "228", TO: "676", TT: "1", TN: "216", TR: "90",
  TM: "993", TV: "688", UG: "256", UA: "380", AE: "971", GB: "44", US: "1", UY: "598", UZ: "998", VU: "678",
  VA: "39", VE: "58", VN: "84", YE: "967", ZM: "260", ZW: "263",
};

/** Countries most SetHub members live in, listed first in the picker. */
export const COMMON_COUNTRIES = ["NG", "GB", "US", "CA", "GH", "IE", "ZA", "AE", "DE", "NL", "AU", "KE"];

/** Countries whose numbers keep their leading 0 after the country code. */
const KEEP_ZERO = new Set(["IT", "SM", "VA"]);

export const DEFAULT_COUNTRY = "NG";

let names: Intl.DisplayNames | null = null;
export function countryName(iso: string) {
  try {
    names ??= new Intl.DisplayNames(["en"], { type: "region" });
    return names.of(iso) ?? iso;
  } catch {
    return iso;
  }
}

/** "Nigeria" / "United Kingdom" (as stored on profiles) → "NG" / "GB". */
export function isoFromCountryName(name: string | null | undefined): string | null {
  if (!name) return null;
  const n = name.trim().toLowerCase();
  for (const iso of Object.keys(DIAL_CODES)) if (countryName(iso).toLowerCase() === n) return iso;
  return null;
}

export function flag(iso: string) {
  return iso.toUpperCase().replace(/./g, (c) => String.fromCodePoint(127397 + c.charCodeAt(0)));
}

/**
 * Turn what someone typed into +<code><number>.
 * Returns "" for an empty field, or null when it can't be a phone number.
 * A number typed with + or 00 keeps its own country code.
 */
export function toE164(raw: string | null | undefined, iso: string | null | undefined): string | null {
  const t = (raw ?? "").trim();
  if (!t) return "";
  if (!/^[+\d\s().\-/]{4,30}$/.test(t)) return null;
  let digits = t.replace(/\D/g, "");
  let international = t.startsWith("+");
  if (!international && digits.startsWith("00")) {
    digits = digits.slice(2);
    international = true;
  }
  if (!international) {
    const country = iso && DIAL_CODES[iso] ? iso : DEFAULT_COUNTRY;
    const code = DIAL_CODES[country];
    // Someone typed their own code without the + (e.g. 2348031234567).
    if (digits.startsWith(code) && digits.length - code.length >= 8 && !digits.startsWith("0")) {
      // keep as is
    } else {
      if (digits.startsWith("0") && !KEEP_ZERO.has(country)) digits = digits.replace(/^0+/, "");
      digits = code + digits;
    }
  }
  return digits.length >= 8 && digits.length <= 15 ? `+${digits}` : null;
}

/** Split +<code><number> into its country and the national part, for editing. */
export function splitE164(value: string | null | undefined, prefer?: string | null): { iso: string; national: string } {
  const v = (value ?? "").trim();
  const fallback = prefer && DIAL_CODES[prefer] ? prefer : DEFAULT_COUNTRY;
  if (!v.startsWith("+")) return { iso: fallback, national: v };
  const digits = v.slice(1).replace(/\D/g, "");
  for (const len of [3, 2, 1]) {
    const code = digits.slice(0, len);
    const matches = Object.keys(DIAL_CODES).filter((k) => DIAL_CODES[k] === code);
    if (matches.length) {
      const iso = prefer && matches.includes(prefer) ? prefer : code === "1" ? "US" : code === "7" ? "RU" : code === "44" ? "GB" : code === "39" ? "IT" : matches[0];
      return { iso, national: digits.slice(len) };
    }
  }
  return { iso: fallback, national: v };
}

/** +2348031234567 → "+234 803 123 4567", for showing numbers to people. */
export function formatPhone(value: string | null | undefined) {
  const v = (value ?? "").trim();
  if (!v.startsWith("+")) return v;
  const { iso, national } = splitE164(v);
  const code = DIAL_CODES[iso];
  const n = national;
  const grouped =
    n.length === 10 ? `${n.slice(0, 3)} ${n.slice(3, 6)} ${n.slice(6)}`
    : n.length === 9 ? `${n.slice(0, 3)} ${n.slice(3, 6)} ${n.slice(6)}`
    : n.length === 11 ? `${n.slice(0, 4)} ${n.slice(4, 7)} ${n.slice(7)}`
    : n.replace(/(\d{3})(?=\d)/g, "$1 ");
  return `+${code} ${grouped}`;
}

/** Read a <PhoneInput name="…"> from a submitted form. "" = left empty, null = not a valid number. */
export function phoneFromForm(form: FormData, name: string) {
  return toE164(String(form.get(name) ?? ""), String(form.get(`${name}_country`) ?? "") || null);
}
