"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { signIn, type AuthState } from "../actions";
import { Alert, Field, SubmitButton } from "@/components/forms";
import { Captcha } from "@/components/auth/captcha";
import { SocialButtons } from "@/components/auth/social-buttons";
import { safeNext } from "@/lib/safe-redirect";

const URL_ERRORS: Record<string, string> = {
  link_expired: "That link has expired or was already used. Sign in, or request a new link.",
  oauth_cancelled: "Sign-in was cancelled. Try again, or use your email and password.",
};

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}

function LoginForm() {
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const urlError = URL_ERRORS[params.get("error") ?? ""];
  const [state, action] = useActionState<AuthState, FormData>(signIn, {});
  const [remember, setRemember] = useState(true);

  return (
    <div className="animate-rise">
      <h1 className="t-h1">Welcome back</h1>
      <p className="t-lead mt-2.5">
        Sign in once and every set you belong to is waiting for you.
      </p>

      <div className="mt-8">
        <SocialButtons next={next} mode="signin" remember={remember} />
      </div>

      <form action={action} className="mt-4 space-y-4" noValidate={false}>
        <input type="hidden" name="next" value={next} />
        {state.error ? <Alert tone="error">{state.error}</Alert> : urlError ? <Alert tone="error">{urlError}</Alert> : null}
        {state.message ? <Alert tone="success">{state.message}</Alert> : null}

        <Field label="Email address" name="email" type="email" required maxLength={254} autoComplete="email" placeholder="you@example.com" defaultValue={state.values?.email} />
        <Field label="Password" name="password" type="password" required autoComplete="current-password" placeholder="••••••••" />

        <div className="flex flex-wrap items-start justify-between gap-3">
          <label className="flex min-h-11 cursor-pointer items-start gap-3 text-sm">
            <input
              type="checkbox" name="remember" checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
              className="h-6 w-6 shrink-0 accent-[var(--color-brand-strong)]"
              aria-describedby="remember-hint"
            />
            <span>
              Keep me signed in on this device
              <span id="remember-hint" className="block text-xs text-[var(--color-subtle)]">Untick on a shared or public computer.</span>
            </span>
          </label>
          <Link href="/forgot-password" className="inline-flex min-h-6 items-center text-sm font-semibold text-[var(--color-brand-dark)] hover:text-[var(--color-brand-deep)]">
            Forgot password?
          </Link>
        </div>

        <Captcha />
        <SubmitButton pendingLabel="Signing you in…">Sign in</SubmitButton>
      </form>

      <p className="mt-7 text-center text-sm text-[var(--color-muted)]">
        New to SetHub?{" "}
        <Link href={next !== "/app" ? `/signup?next=${encodeURIComponent(next)}` : "/signup"} className="font-semibold text-[var(--color-brand-dark)] hover:text-[var(--color-brand-deep)]">
          Create an account
        </Link>
      </p>
    </div>
  );
}
