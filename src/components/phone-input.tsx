"use client";

import { useEffect, useMemo, useState } from "react";
import { COMMON_COUNTRIES, DIAL_CODES, countryName, flag, splitE164, toE164 } from "@/lib/phone";

const EXAMPLES: Record<string, string> = {
  NG: "0803 123 4567",
  GB: "07700 900123",
  US: "(201) 555-0123",
  CA: "(416) 555-0123",
  GH: "024 123 4567",
  IE: "085 123 4567",
  ZA: "071 123 4567",
  KE: "0712 345678",
  AE: "050 123 4567",
};

/**
 * Country code + phone number. Submits two fields: `name` (the number as
 * typed) and `${name}_country` (ISO code); read them with phoneFromForm().
 * A number typed with its own + code wins over the picker.
 */
export function PhoneInput({
  name,
  id = name,
  label,
  defaultValue = "",
  defaultCountry,
  hint,
  required,
  autoComplete = "tel-national",
  guessCountry = false,
}: {
  name: string;
  id?: string;
  label?: string;
  defaultValue?: string | null;
  /** ISO code to start with when the saved number has none (e.g. the member's country). */
  defaultCountry?: string | null;
  hint?: string;
  required?: boolean;
  autoComplete?: string;
  /** Start from the browser's region (sign-up) when there's nothing better to go on. */
  guessCountry?: boolean;
}) {
  const start = useMemo(() => splitE164(defaultValue, defaultCountry), [defaultValue, defaultCountry]);
  const [iso, setIso] = useState(start.iso);
  const [number, setNumber] = useState(start.national);

  useEffect(() => {
    if (!guessCountry || defaultValue || defaultCountry) return;
    try {
      const region = new Intl.Locale(navigator.language).maximize().region;
      if (region && DIAL_CODES[region]) setIso(region);
    } catch {
      /* keep the default */
    }
  }, [guessCountry, defaultValue, defaultCountry]);

  const options = useMemo(() => {
    const rest = Object.keys(DIAL_CODES)
      .filter((c) => !COMMON_COUNTRIES.includes(c))
      .sort((a, b) => countryName(a).localeCompare(countryName(b)));
    return { common: COMMON_COUNTRIES, rest };
  }, []);

  const typedOwnCode = number.trim().startsWith("+") || number.trim().startsWith("00");
  const full = number.trim() ? toE164(number, iso) : "";

  return (
    <div className="min-w-0">
      {label ? <label className="field-label" htmlFor={id}>{label}{required ? " *" : ""}</label> : null}
      <div className="flex min-w-0 gap-2">
        {/* The server and the browser can spell a country differently, hence suppressHydrationWarning. */}
        {/* Shows just flag and code when closed; the list itself has full country names. */}
        <div className={`field relative flex w-[6.4rem] shrink-0 items-center gap-1.5 pl-3 pr-2 focus-within:ring-2 focus-within:ring-[var(--color-brand)] ${typedOwnCode ? "opacity-50" : ""}`}>
          <span aria-hidden="true" className="text-base leading-none">{flag(iso)}</span>
          <span aria-hidden="true" className="tabular text-sm font-medium">+{DIAL_CODES[iso]}</span>
          <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" className="ml-auto text-[var(--color-subtle)]" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="m6 9 6 6 6-6" /></svg>
          <select
            name={`${name}_country`}
            value={iso}
            onChange={(e) => setIso(e.target.value)}
            aria-label={`Country code, ${countryName(iso)} +${DIAL_CODES[iso]}`}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            disabled={typedOwnCode}
          >
            <optgroup label="Common">
              {options.common.map((c) => (
                <option key={c} value={c} suppressHydrationWarning>{`${flag(c)} ${countryName(c)} (+${DIAL_CODES[c]})`}</option>
              ))}
            </optgroup>
            <optgroup label="All countries">
              {options.rest.map((c) => (
                <option key={c} value={c} suppressHydrationWarning>{`${flag(c)} ${countryName(c)} (+${DIAL_CODES[c]})`}</option>
              ))}
            </optgroup>
          </select>
        </div>
        {/* A disabled select doesn't submit; keep the country in the form anyway. */}
        {typedOwnCode ? <input type="hidden" name={`${name}_country`} value={iso} /> : null}
        <input
          id={id}
          name={name}
          type="tel"
          inputMode="tel"
          autoComplete={autoComplete}
          className="field min-w-0 flex-1"
          value={number}
          onChange={(e) => setNumber(e.target.value)}
          placeholder={EXAMPLES[iso] ?? "Phone number"}
          maxLength={24}
          required={required}
        />
      </div>
      <p className={`mt-1.5 text-xs ${full === null ? "text-[var(--color-critical-ink)]" : "text-[var(--color-subtle)]"}`}>
        {full === null
          ? "That doesn't look like a full phone number."
          : full
            ? <>Saved as <span className="tabular font-medium text-[var(--color-ink-2)]">{full}</span>{hint ? ` · ${hint}` : ""}</>
            : hint ?? "Choose your country, then type your number."}
      </p>
    </div>
  );
}
