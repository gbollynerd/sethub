"use client";

import { useState } from "react";
import { IconWhatsapp } from "@/components/icons";

type Mode = "same" | "other" | "none";

/**
 * Phone number plus an explicit "is it on WhatsApp?" choice. A Message button
 * only appears on the profile when the member confirms a WhatsApp number.
 */
export function PhoneWhatsappFields({
  phone,
  whatsapp,
  initialMode,
}: {
  phone: string;
  whatsapp: string;
  initialMode: Mode;
}) {
  const [mode, setMode] = useState<Mode>(initialMode);

  const option = (value: Mode, label: string) => (
    <label className="flex cursor-pointer items-center gap-2.5 text-sm">
      <input
        type="radio" name="whatsapp_mode" value={value} checked={mode === value}
        onChange={() => setMode(value)} className="h-4 w-4 accent-[var(--color-brand)]"
      />
      {label}
    </label>
  );

  return (
    <div className="space-y-3 sm:col-span-2">
      <div>
        <label className="field-label" htmlFor="acc-phone">Phone</label>
        <input id="acc-phone" className="field" name="phone" type="tel" defaultValue={phone} autoComplete="tel" placeholder="0803 123 4567" />
      </div>

      <fieldset className="rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-surface-2)] p-3.5">
        <legend className="flex items-center gap-1.5 px-1 text-sm font-semibold">
          <IconWhatsapp size={15} className="text-[#25D366]" /> WhatsApp
        </legend>
        <div className="space-y-2">
          {option("same", "This phone number is on WhatsApp")}
          {option("other", "I use a different number for WhatsApp")}
          {option("none", "I'm not on WhatsApp / don't show a button")}
        </div>
        {mode === "other" ? (
          <input
            className="field mt-3" name="whatsapp" type="tel" defaultValue={whatsapp}
            placeholder="+234 803 123 4567" aria-label="WhatsApp number"
          />
        ) : null}
        <p className="mt-2.5 text-xs text-[var(--color-subtle)]">
          {mode === "none"
            ? "No Message button will appear on your profile."
            : "Adds a “Message” button on your profile that opens a WhatsApp chat. Choose who can see it under Privacy."}
        </p>
      </fieldset>
    </div>
  );
}
