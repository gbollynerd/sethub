"use client";

import { useEffect } from "react";
import { createClient } from "@/lib/supabase/client";

const EVERY_MS = 60_000;

/**
 * Tells SetHub you're here while the app is open and on screen, so classmates
 * see a green dot on your card on People. Only the time of the last ping is
 * kept. Nothing is sent while the tab is hidden or the phone is locked.
 */
export function PresencePing() {
  useEffect(() => {
    const supabase = createClient();
    const ping = () => {
      if (document.visibilityState === "visible") void supabase.rpc("touch_presence");
    };
    ping();
    const timer = window.setInterval(ping, EVERY_MS);
    document.addEventListener("visibilitychange", ping);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", ping);
    };
  }, []);
  return null;
}
