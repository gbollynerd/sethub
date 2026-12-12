/** Currencies a set can bill in. Nigerian sets mostly use NGN; diaspora chapters the others. */
export const CURRENCIES = [
  { value: "NGN", label: "NGN — Nigerian naira (₦)" },
  { value: "USD", label: "USD — US dollar ($)" },
  { value: "GBP", label: "GBP — British pound (£)" },
  { value: "EUR", label: "EUR — Euro (€)" },
  { value: "CAD", label: "CAD — Canadian dollar" },
  { value: "GHS", label: "GHS — Ghanaian cedi (₵)" },
  { value: "KES", label: "KES — Kenyan shilling" },
  { value: "ZAR", label: "ZAR — South African rand" },
  { value: "XOF", label: "XOF — West African CFA franc" },
] as const;

const CODES = new Set<string>(CURRENCIES.map((c) => c.value));

/** A currency from a form, or the fallback when it isn't one we support. */
export function currencyFrom(value: FormDataEntryValue | null, fallback = "NGN"): string {
  const v = String(value ?? "").trim().toUpperCase();
  return CODES.has(v) ? v : fallback;
}

/** Options for a select, keeping an older value that isn't in the list. */
export function currencyOptions(current?: string | null) {
  const list: Array<{ value: string; label: string }> = CURRENCIES.map((c) => ({ value: c.value, label: c.label }));
  if (current && !CODES.has(current)) list.unshift({ value: current, label: current });
  return list;
}
