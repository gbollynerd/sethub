"use client";

import { useActionState } from "react";
import { completeProfile, type AuthState } from "../actions";
import { Alert, Field, SubmitButton } from "@/components/forms";
import { PhoneInput } from "@/components/phone-input";

export function WelcomeForm({
  next, email, firstName, lastName, phone,
}: { next: string; email: string; firstName: string; lastName: string; phone: string }) {
  const [state, action] = useActionState<AuthState, FormData>(completeProfile, {});
  return (
    <div className="animate-rise">
      <h1 className="t-h1">One last thing</h1>
      <p className="t-lead mt-2.5">
        How should classmates see your name? Use the name they&apos;ll recognise from school.
      </p>
      {email ? <p className="mt-2 text-sm text-[var(--color-muted)]">Signed in as {email}</p> : null}

      <form action={action} className="mt-8 space-y-4">
        <input type="hidden" name="next" value={next} />
        {state.error ? <Alert tone="error">{state.error}</Alert> : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="First name" name="first_name" required maxLength={60} autoComplete="given-name" defaultValue={firstName} placeholder="John" />
          <Field label="Last name" name="last_name" required maxLength={60} autoComplete="family-name" defaultValue={lastName} placeholder="Doe" />
        </div>
        <PhoneInput name="phone" id="phone" label="Phone number" defaultValue={phone} guessCountry hint="Optional. Used for WhatsApp and dues reminders." />
        <label className="flex cursor-pointer items-start gap-3 text-sm text-[var(--color-ink)]">
          <input type="checkbox" name="age_confirmed" required className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--color-brand)]" />
          <span>I&apos;m 18 or older. SetHub is for alumni, not current students.</span>
        </label>
        <SubmitButton pendingLabel="Saving…">Continue</SubmitButton>
      </form>
    </div>
  );
}
