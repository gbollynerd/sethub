"use client";

import { Analytics } from "@vercel/analytics/next";

/**
 * Vercel Web Analytics: cookie-free page counts, referrers, countries and devices.
 * Private links are reported as patterns, so invite tokens, set IDs and other
 * IDs never leave the app, and query strings are dropped.
 */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function redact(raw: string): string {
  try {
    const url = new URL(raw);
    const parts = url.pathname.split("/");
    const out = parts.map((seg, i) => {
      const prev = parts[i - 1];
      if (prev === "invite" && seg) return "[token]";
      if (prev === "s" && seg) return "[set]";
      if (UUID.test(seg) || /^\d{4,}$/.test(seg)) return "[id]";
      return seg;
    });
    url.pathname = out.join("/");
    url.search = "";
    url.hash = "";
    return url.toString();
  } catch {
    return raw;
  }
}

export function SiteAnalytics() {
  return <Analytics beforeSend={(event) => ({ ...event, url: redact(event.url) })} />;
}
