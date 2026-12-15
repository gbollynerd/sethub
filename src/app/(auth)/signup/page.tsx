"use client";

import Link from "next/link";
import { PhoneInput } from "@/components/phone-input";
import { Suspense, useActionState, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { signUp, type AuthState } from "../actions";
import { Alert, Field, SubmitButton } from "@/components/forms";
import { Captcha } from "@/components/auth/captcha";
import { SocialButtons } from "@/components/auth/social-buttons";
import { safeInviteToken, safeNext } from "@/lib/safe-redirect";

export default function SignupPage() {
  return (
    <Suspense fallback={null}>
      <SignupForm />
    </Suspense>
  );
}

function SignupForm() {
  const params = useSearchParams();
  const invite = safeInviteToken(params.get("invite"));
  // A shared link (poll, quiz, election, project) opens straight after sign-up.
  const asked = safeNext(params.get("next"), "");
  const next = invite ? `/invite/${invite}` : asked || "/onboarding";
  const [state, action] = useActionState<AuthState, FormData>(signUp, {});
  const v = state.values ?? {};
  // When the form first appeared. Scripts that submit instantly are turned away.
  // Timed on this device, so a wrong phone clock doesn't matter.
  const [shownAt, setShownAt] = useState(0);
  const elapsedRef = useRef<HTMLInputElement>(null);
  useEffect(() => setShownAt(performance.now()), []);

  return (
    <div className="animate-rise">
      <h1 className="t-h1">Create your account</h1>
      <p className="t-lead mt-2.5">
        One account for every school community you belong to.
      </p>

      <div className="mt-8">
        <SocialButtons next={next} mode="signup" />
      </div>

      <form
        action={action}
        onSubmit={() => {
          if (elapsedRef.current) elapsedRef.current.value = shownAt ? String(Math.round(performance.now() - shownAt)) : "";
        }}
        className="mt-4 space-y-4"
      >
        <input type="hidden" name="invite" value={invite} />
        <input type="hidden" name="next" value={asked} />
        <input ref={elapsedRef} type="hidden" name="elapsed_ms" defaultValue="" />
        {/* Left empty by people; filled in by bots that complete every field. */}
        <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
          <label>
            Leave this empty
            <input type="text" name="company_website" tabIndex={-1} autoComplete="off" defaultValue="" />
          </label>
        </div>
        {state.error ? <Alert tone="error">{state.error}</Alert> : null}
        {state.message ? <Alert tone="success">{state.message}</Alert> : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="First name" name="first_name" required maxLength={60} autoComplete="given-name" placeholder="John" defaultValue={v.first_name} />
          <Field label="Last name" name="last_name" required maxLength={60} autoComplete="family-name" placeholder="Doe" defaultValue={v.last_name} />
        </div>
        <Field label="Email address" name="email" type="email" required maxLength={254} autoComplete="email" placeholder="you@example.com" defaultValue={v.email} />
        <PhoneInput
          name="phone" id="phone" label="Phone number" defaultValue={v.phone} defaultCountry={v.phone_country || null}
          guessCountry hint="Optional. Used for WhatsApp and dues reminders."
        />
        <Field
          label="Password" name="password" type="password" required minLength={8} maxLength={72} autoComplete="new-password"
          placeholder="At least 8 characters" hint="At least 8 characters with a letter and a number. Don't reuse one from elsewhere."
        />

        <label className="flex cursor-pointer items-start gap-3 text-sm text-[var(--color-ink)]">
          <input type="checkbox" name="age_confirmed" required defaultChecked={v.age_confirmed === "on"} className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--color-brand)]" />
          <span>I&apos;m 18 or older. SetHub is for alumni, not current students.</span>
        </label>

        <Captcha />
        <SubmitButton pendingLabel="Creating your account…">Create account</SubmitButton>

        <p className="text-center text-xs leading-relaxed text-[var(--color-subtle)]">
          By creating an account you agree to our{" "}
          <Link href="/terms" className="underline underline-offset-2 hover:text-[var(--color-ink)]">Terms of use</Link> and{" "}
          <Link href="/privacy" className="underline underline-offset-2 hover:text-[var(--color-ink)]">Privacy policy</Link>.
        </p>
      </form>

      <p className="mt-6 text-center text-sm text-[var(--color-muted)]">
        Already have an account?{" "}
        <Link href={invite || asked ? `/login?next=${encodeURIComponent(next)}` : "/login"} className="font-semibold text-[var(--color-brand-dark)] hover:text-[var(--color-brand-deep)]">
          Sign in
        </Link>
      </p>
    </div>
  );
}
