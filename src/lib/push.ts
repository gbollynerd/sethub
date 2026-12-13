"use client";

/**
 * Web Push for the installed app.
 *
 * ensurePushSubscription() is safe to call often: it does nothing unless the
 * member has already allowed notifications, and otherwise makes sure this
 * device has a live push subscription saved against the signed-in account.
 * iOS sometimes drops subscriptions silently, so the app calls this every
 * time it opens or comes back to the front.
 */
import { createClient } from "@/lib/supabase/client";

function pushSupported() {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

function b64urlToBytes(b64: string) {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

function sameKey(a: ArrayBuffer | null | undefined, b: Uint8Array) {
  if (!a) return false;
  const x = new Uint8Array(a);
  return x.length === b.length && x.every((v, i) => v === b[i]);
}

let inflight: Promise<boolean> | null = null;

export function ensurePushSubscription(): Promise<boolean> {
  if (!pushSupported() || Notification.permission !== "granted") return Promise.resolve(false);
  inflight ??= (async () => {
    try {
      const supabase = createClient();
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) return false;

      const { data: publicKey } = await supabase.rpc("push_public_key");
      if (!publicKey) return false;
      const key = b64urlToBytes(publicKey as string);

      await navigator.serviceWorker.register("/sw.js").catch(() => undefined);
      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (sub && !sameKey(sub.options.applicationServerKey, key)) {
        await sub.unsubscribe().catch(() => undefined);
        sub = null;
      }
      sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });

      const json = sub.toJSON();
      const { error } = await supabase.rpc("push_subscribe", {
        p_endpoint: sub.endpoint,
        p_p256dh: json.keys?.p256dh ?? "",
        p_auth: json.keys?.auth ?? "",
        p_user_agent: navigator.userAgent,
      });
      return !error;
    } catch {
      return false; // push is best-effort
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}

/** Stop this device getting pushes (on sign-out). */
export async function removePushSubscription() {
  if (!pushSupported()) return;
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = await reg?.pushManager.getSubscription();
    if (!sub) return;
    await createClient().rpc("push_unsubscribe", { p_endpoint: sub.endpoint });
    await sub.unsubscribe();
  } catch {
    /* ignore */
  }
}

/** Opening the app clears the number on the home-screen icon. */
export function clearIconBadge() {
  const nav = navigator as Navigator & { clearAppBadge?: () => Promise<void> };
  try {
    void nav.clearAppBadge?.();
  } catch {
    /* unsupported */
  }
}
