"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { IconApple, IconGoogle } from "@/components/icons";
import { Spinner } from "@/components/forms";

type Provider = "google" | "apple";

/**
 * "Continue with Google / Apple". Works for both sign-in and sign-up: the
 * first time someone uses a provider Supabase creates their account, and the
 * callback sends them to /welcome if we still need their name.
 *
 * Providers that aren't switched on in Supabase are hidden, so the buttons
 * can ship before the dashboard is configured.
 */
export function SocialButtons({ next, mode }: { next: string; mode: "signin" | "signup" }) {
  const [enabled, setEnabled] = useState<Record<Provider, boolean> | null>(null);
  const [busy, setBusy] = useState<Provider | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) return setEnabled({ google: false, apple: false });
    let alive = true;
    fetch(`${url}/auth/v1/settings`, { headers: { apikey: key } })
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((s: { external?: Record<string, boolean> }) => {
        if (alive) setEnabled({ google: Boolean(s.external?.google), apple: Boolean(s.external?.apple) });
      })
      .catch(() => alive && setEnabled({ google: true, apple: true }));
    return () => {
      alive = false;
    };
  }, []);

  const go = async (provider: Provider) => {
    setError(null);
    setBusy(provider);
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
          ? `${provider === "google" ? "Google" : "Apple"} sign-in isn't switched on yet. Use your email for now.`
          : err.message,
      );
    }
    // On success the browser is already navigating to the provider.
  };

  if (!enabled || (!enabled.google && !enabled.apple)) return null;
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
      {enabled.apple ? (
        <button
          type="button" onClick={() => go("apple")} disabled={busy !== null}
          className="btn w-full justify-center gap-2.5 bg-black text-white hover:bg-black/85"
        >
          {busy === "apple" ? <Spinner /> : <IconApple size={18} />} {verb} with Apple
        </button>
      ) : null}
      {error ? <p className="text-center text-xs text-[var(--color-critical-ink)]" role="alert">{error}</p> : null}
      <div className="flex items-center gap-3 pt-2 text-xs text-[var(--color-subtle)]">
        <span className="h-px flex-1 bg-[var(--color-line)]" /> or use your email <span className="h-px flex-1 bg-[var(--color-line)]" />
      </div>
    </div>
  );
}
