"use client";

import Script from "next/script";

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

/**
 * Cloudflare Turnstile bot check for the sign-up, sign-in and reset forms.
 * Renders nothing until NEXT_PUBLIC_TURNSTILE_SITE_KEY is set. Turnstile adds a
 * hidden `cf-turnstile-response` field to the form; the server actions pass it
 * to Supabase Auth as `captchaToken`, which verifies it when CAPTCHA protection
 * is switched on in Supabase (Authentication → Attack Protection).
 * Turn both on together: Supabase rejects sign-ins without a token once it's on.
 */
export function Captcha() {
  if (!SITE_KEY) return null;
  return (
    <>
      <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js" strategy="afterInteractive" async defer />
      <div className="cf-turnstile" data-sitekey={SITE_KEY} data-size="flexible" data-theme="light" data-appearance="interaction-only" />
    </>
  );
}

export const captchaEnabled = Boolean(SITE_KEY);
