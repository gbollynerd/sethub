"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { REMEMBER_COOKIE, REMEMBER_MAX_AGE } from "@/lib/remember";
import { safeInviteToken, safeNext } from "@/lib/safe-redirect";
import { leakedPasswordProblem } from "@/lib/leaked-password";
import { isEmail, isPersonName, passwordProblem } from "@/lib/validate";
import { phoneFromForm } from "@/lib/phone";

/** Turnstile token from the form, if CAPTCHA is on (see components/auth/captcha.tsx). */
function captchaToken(formData: FormData): string | undefined {
  const t = String(formData.get("cf-turnstile-response") ?? "").trim();
  return t ? t.slice(0, 2048) : undefined;
}

function isCaptchaError(message: string) {
  return /captcha/i.test(message);
}

export interface AuthState {
  error?: string;
  message?: string;
  /** Echoed back so a failed submit doesn't wipe what the person typed. */
  values?: Record<string, string>;
}

/** Records the device's "keep me signed in" choice (strictly necessary cookie). */
async function setRemember(remember: boolean) {
  const store = await cookies();
  store.set(REMEMBER_COOKIE, remember ? "1" : "0", {
    path: "/",
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    httpOnly: false, // the browser client reads it when refreshing tokens
    maxAge: REMEMBER_MAX_AGE,
  });
}

async function siteUrl() {
  const configured = process.env.NEXT_PUBLIC_SITE_URL;
  if (configured) return configured.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

export async function signIn(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const next = safeNext(String(formData.get("next") ?? ""));

  const remember = formData.get("remember") === "on";
  const values = { email, remember: remember ? "on" : "off" };
  if (!email || !password) return { error: "Enter your email address and password.", values };
  if (!isEmail(email)) return { error: "That doesn't look like an email address.", values };

  await setRemember(remember);
  const supabase = await createClient({ remember });
  const { error } = await supabase.auth.signInWithPassword({ email, password, options: { captchaToken: captchaToken(formData) } });

  if (error) {
    if (isCaptchaError(error.message)) return { error: "Please complete the security check and try again.", values };
    if (error.message.toLowerCase().includes("email not confirmed")) {
      return { error: "Confirm your email address first — check your inbox for the link.", values };
    }
    if (error.status === 429) return { error: "Too many attempts. Wait a minute and try again.", values };
    return { error: "That email and password combination did not work.", values };
  }

  revalidatePath("/", "layout");
  redirect(next);
}

export async function signUp(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const firstName = String(formData.get("first_name") ?? "").trim().replace(/\s+/g, " ");
  const lastName = String(formData.get("last_name") ?? "").trim().replace(/\s+/g, " ");
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const phoneRaw = String(formData.get("phone") ?? "");
  const inviteToken = safeInviteToken(String(formData.get("invite") ?? ""));
  const asked = safeNext(String(formData.get("next") ?? ""), "");
  const after = inviteToken ? `/invite/${inviteToken}` : asked || "/onboarding";
  const ageConfirmed = formData.get("age_confirmed") === "on";
  const values = { first_name: firstName, last_name: lastName, email, phone: phoneRaw.trim(), phone_country: String(formData.get("phone_country") ?? ""), age_confirmed: ageConfirmed ? "on" : "" };

  // Bot checks: a hidden field people never see, and a form sent within
  // three seconds of appearing. Both get the same plain message.
  const elapsed = Number(formData.get("elapsed_ms") || 0);
  const honeypot = String(formData.get("company_website") ?? "");
  if (honeypot || !Number.isFinite(elapsed) || elapsed < 3000) {
    return { error: "We couldn't create your account. Please wait a moment and try again.", values };
  }

  if (!firstName || !lastName) return { error: "Tell us your first and last name.", values };
  if (!isPersonName(firstName) || !isPersonName(lastName)) {
    return { error: "Names can only use letters, spaces, hyphens and apostrophes (up to 60 characters).", values };
  }
  if (!isEmail(email)) return { error: "Enter a valid email address.", values };
  const phone = phoneFromForm(formData, "phone");
  if (phone === null) return { error: "Check your phone number: choose your country, then type the number.", values };
  const pwProblem = passwordProblem(password) ?? (await leakedPasswordProblem(password));
  if (pwProblem) return { error: pwProblem, values };
  if (!ageConfirmed) return { error: "Please tick the box to confirm you're 18 or older.", values };

  await setRemember(true);
  const supabase = await createClient({ remember: true });
  const base = await siteUrl();

  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { first_name: firstName, last_name: lastName, phone, age_confirmed: true },
      emailRedirectTo: `${base}/auth/callback?next=${encodeURIComponent(after)}`,
      captchaToken: captchaToken(formData),
    },
  });

  if (error) {
    if (isCaptchaError(error.message)) return { error: "Please complete the security check and try again.", values };
    if (error.message.toLowerCase().includes("already registered")) {
      return { error: "There is already an account with that email. Try signing in instead.", values };
    }
    if (error.status === 429 || error.message.toLowerCase().includes("rate limit")) {
      return {
        error:
          "Lots of classmates are signing up right now, so confirmation emails are queued. Please try again in a few minutes.",
        values,
      };
    }
    return { error: "We couldn't create your account. Please try again.", values };
  }

  const { data } = await supabase.auth.getSession();
  if (data.session) {
    revalidatePath("/", "layout");
    redirect(after);
  }

  return {
    message:
      "Almost there — we sent a confirmation link to your email. Open it to activate your account.",
  };
}

export async function requestPasswordReset(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!email) return { error: "Enter the email address on your account." };
  if (!isEmail(email)) return { error: "That doesn't look like an email address." };

  const supabase = await createClient();
  const base = await siteUrl();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${base}/auth/callback?next=/reset-password`,
    captchaToken: captchaToken(formData),
  });

  if (error) {
    if (isCaptchaError(error.message)) return { error: "Please complete the security check and try again." };
    if (error.status === 429 || error.message.toLowerCase().includes("rate limit")) {
      return { error: "Too many emails have gone out in the last hour. Please try again in a few minutes." };
    }
    // Don't reveal whether the address has an account.
  }
  return { message: "If that address has an account, a reset link is on its way." };
}

export async function updatePassword(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const password = String(formData.get("password") ?? "");
  const confirm = formData.get("confirm");
  const pwProblem = passwordProblem(password) ?? (await leakedPasswordProblem(password));
  if (pwProblem) return { error: pwProblem };
  if (confirm !== null && String(confirm) !== password) return { error: "The two passwords don't match." };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Your reset link has expired. Request a new one." };
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: error.message };

  revalidatePath("/", "layout");
  redirect("/app");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect("/login");
}

/** Fills in the name (and optionally phone) after a Google sign-up. */
export async function completeProfile(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const firstName = String(formData.get("first_name") ?? "").trim().replace(/\s+/g, " ");
  const lastName = String(formData.get("last_name") ?? "").trim().replace(/\s+/g, " ");
  const phone = phoneFromForm(formData, "phone");
  const next = safeNext(String(formData.get("next") ?? ""), "/onboarding");

  if (!firstName || !lastName) return { error: "Tell us your first and last name." };
  if (!isPersonName(firstName) || !isPersonName(lastName)) {
    return { error: "Names can only use letters, spaces, hyphens and apostrophes (up to 60 characters)." };
  }
  if (phone === null) return { error: "Check your phone number: choose your country, then type the number." };
  if (formData.get("age_confirmed") !== "on") return { error: "Please tick the box to confirm you're 18 or older." };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { error } = await supabase
    .from("profiles")
    .update({ first_name: firstName, last_name: lastName, age_confirmed_at: new Date().toISOString(), ...(phone ? { phone } : {}) })
    .eq("id", user.id);
  if (error) return { error: "We couldn't save that. Please try again." };

  revalidatePath("/", "layout");
  redirect(next);
}
