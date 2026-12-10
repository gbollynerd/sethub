"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { IconGoogle } from "@/components/icons";
import { REMEMBER_COOKIE, REMEMBER_MAX_AGE } from "@/lib/remember";
import { Spinner } from "@/components/forms";

type Provider = "google";

/**
 * "Continue with Google". Works for both sign-in and sign-up: the
 * first time someone uses a provider Supabase creates their account, and the
 * callback sends them to /welcome if we still need their name.
 *
 * Hidden until Google is switched on in Supabase. Apple sign-in was removed
 * for now (10 Dec 2026); add "apple" back here to restore it.
 *
 * `remember` carries the "keep me signed in" box across the Google round trip.
 */
export function SocialButtons({ next, mode, remember = true }: { next: string; mode: "signin" | "signup"; remember?: boolean }) {
  const [enabled, setEnabled] = useState<Record<Provider, boolean> | null>(null);
  const [busy, setBusy] = useState<Provider | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) return setEnabled({ google: false });
    let alive = true;
    fetch(`${url}/auth/v1/settings`, { headers: { apikey: key } })
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((s: { external?: Record<string, boolean> }) => {
        if (alive) setEnabled({ google: Boolean(s.external?.google) });
      })
      .catch(() => alive && setEnabled({ google: true }));
    return () => {
      alive = false;
    };
  }, []);

  const go = async (provider: Provider) => {
    setError(null);
    setBusy(provider);
    document.cookie = `${REMEMBER_COOKIE}=${remember ? "1" : "0"}; Path=/; Max-Age=${REMEMBER_MAX_AGE}; SameSite=Lax${window.location.protocol === "https:" ? "; Secure" : ""}`;
    const supabase = createClient();
    const { error: err } = await supabase.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`,
        // Google: always show the account picker so shared phones don't sign in the wrong person.
        queryParams: provider === "google" ? { prompt: "select_account" } : undefined,
      },
    });
    if (err) {
      setBusy(null);
      setError(
        /not enabled|unsupported provider/i.test(err.message)
          ? "Google sign-in isn't switched on yet. Use your email for now."
          : err.message,
      );
    }
    // On success the browser is already navigating to the provider.
  };

  if (!enabled || !enabled.google) return null;
  const verb = mode === "signup" ? "Sign up" : "Continue";

  return (
    <div className="space-y-2.5">
      {enabled.google ? (
        <button
          type="button" onClick={() => go("google")} disabled={busy !== null}
          className="btn btn-ghost w-full justify-center gap-2.5 !bg-[var(--color-surface)]"
        >
          {busy === "google" ? <Spinner /> : <IconGoogle size={18} />} {verb} with Google
        </button>
      ) : null}
      {error ? <p className="text-center text-xs text-[var(--color-critical-ink)]" role="alert">{error}</p> : null}
      <div className="flex items-center gap-3 pt-2 text-xs text-[var(--color-subtle)]">
        <span className="h-px flex-1 bg-[var(--color-line)]" /> or use your email <span className="h-px flex-1 bg-[var(--color-line)]" />
      </div>
    </div>
  );
}
