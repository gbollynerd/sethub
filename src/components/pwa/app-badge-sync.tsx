"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { setAppBadge } from "@/lib/pwa";

/**
 * Keeps the number on the installed app's home-screen icon honest. Push sets
 * it when something arrives; this lowers it again once things are read: when
 * the app opens or comes back to the foreground, on each page change, and
 * right after a chat channel is marked read.
 */
export function AppBadgeSync() {
  const pathname = usePathname();

  useEffect(() => {
    const nav = navigator as Navigator & { setAppBadge?: unknown };
    if (!nav.setAppBadge) return;
    const supabase = createClient();
    let alive = true;
    let pending: number | undefined;
    const sync = () => {
      window.clearTimeout(pending);
      // Let any "mark as read" from the page land first.
      pending = window.setTimeout(async () => {
        const { data, error } = await supabase.rpc("my_app_badge");
        if (alive && !error && typeof data === "number") setAppBadge(data);
      }, 1200);
    };
    sync();
    const onVisible = () => { if (document.visibilityState === "visible") sync(); };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("sethub:read", sync);
    return () => {
      alive = false;
      window.clearTimeout(pending);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("sethub:read", sync);
    };
  }, [pathname]);

  return null;
}
