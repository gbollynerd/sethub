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
      // A Supabase query only sends once something waits on it, hence .then().
      if (document.visibilityState === "visible") supabase.rpc("touch_presence").then(() => undefined, () => undefined);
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
