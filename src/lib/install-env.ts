"use client";

/**
 * Where is this person reading SetHub, and how (if at all) can they install it?
 *
 * Installing a web app works differently in every browser, and not at all in
 * the browsers built into chat and social apps (WhatsApp, Instagram,
 * Facebook…), which is where most invite links get opened. The install prompt
 * uses this to show the right steps, or to send people to a real browser first.
 */

export type InApp =
  | "whatsapp" | "instagram" | "facebook" | "messenger" | "linkedin" | "twitter"
  | "tiktok" | "snapchat" | "telegram" | "line" | "google" | "webview";

export type Os = "ios" | "android" | "mac" | "windows" | "other";
export type Browser = "safari" | "chrome" | "edge" | "firefox" | "samsung" | "opera" | "other";

export interface InstallEnv {
  os: Os;
  browser: Browser;
  inApp: InApp | null;
  standalone: boolean;
  mobile: boolean;
  /** iOS version as major*100 + minor (iOS 16.4 → 1604), so it compares correctly. */
  iosVersion: number | null;
}

export const IN_APP_NAMES: Record<InApp, string> = {
  whatsapp: "WhatsApp",
  instagram: "Instagram",
  facebook: "Facebook",
  messenger: "Messenger",
  linkedin: "LinkedIn",
  twitter: "X",
  tiktok: "TikTok",
  snapchat: "Snapchat",
  telegram: "Telegram",
  line: "LINE",
  google: "the Google app",
  webview: "this app",
};

export const BROWSER_NAMES: Record<Browser, string> = {
  safari: "Safari",
  chrome: "Chrome",
  edge: "Edge",
  firefox: "Firefox",
  samsung: "Samsung Internet",
  opera: "Opera",
  other: "your browser",
};

export function isStandaloneNow() {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia?.("(display-mode: standalone)").matches ||
    window.matchMedia?.("(display-mode: window-controls-overlay)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export function detectInstallEnv(ua = typeof navigator === "undefined" ? "" : navigator.userAgent): InstallEnv {
  const standalone = isStandaloneNow();
  const touchMac = /Macintosh/.test(ua) && typeof navigator !== "undefined" && navigator.maxTouchPoints > 1; // iPadOS
  const os: Os = /iPhone|iPad|iPod/.test(ua) || touchMac
    ? "ios"
    : /Android/.test(ua)
      ? "android"
      : /Macintosh|Mac OS X/.test(ua)
        ? "mac"
        : /Windows/.test(ua)
          ? "windows"
          : "other";

  let inApp: InApp | null = null;
  if (/WhatsApp/i.test(ua)) inApp = "whatsapp";
  else if (/Instagram/i.test(ua)) inApp = "instagram";
  else if (/FBAN\/Messenger|MessengerForiOS|MessengerLite/i.test(ua)) inApp = "messenger";
  else if (/FBAN|FBAV|FB_IAB|FBIOS|FB4A/i.test(ua)) inApp = "facebook";
  else if (/LinkedInApp/i.test(ua)) inApp = "linkedin";
  else if (/Twitter(Android)?\b/i.test(ua)) inApp = "twitter";
  else if (/musical_ly|BytedanceWebview|TikTok/i.test(ua)) inApp = "tiktok";
  else if (/Snapchat/i.test(ua)) inApp = "snapchat";
  else if (/Telegram/i.test(ua)) inApp = "telegram";
  else if (/\bLine\//.test(ua)) inApp = "line";
  else if (os === "ios" && /\bGSA\//.test(ua)) inApp = "google";
  else if (os === "android" && /; wv\)/.test(ua)) inApp = "webview";
  // An iPhone page with no "Safari/" token is a bare in-app web view (unless installed).
  else if (os === "ios" && !standalone && !/Safari\//.test(ua)) inApp = "webview";

  let browser: Browser = "other";
  if (os === "ios") {
    browser = /CriOS/.test(ua) ? "chrome" : /FxiOS/.test(ua) ? "firefox" : /EdgiOS/.test(ua) ? "edge" : /OPiOS|OPT\//.test(ua) ? "opera" : "safari";
  } else if (/SamsungBrowser/.test(ua)) browser = "samsung";
  else if (/Edg(A|e)?\//.test(ua)) browser = "edge";
  else if (/OPR\/|Opera/.test(ua)) browser = "opera";
  else if (/Firefox\//.test(ua)) browser = "firefox";
  else if (/Chrome\//.test(ua)) browser = "chrome";
  else if (/Safari\//.test(ua)) browser = "safari";

  const v = ua.match(/OS (\d+)[._](\d+)/);
  const iosVersion = os === "ios" && v ? Number(v[1]) * 100 + Number(v[2]) : null;
  const mobile = os === "ios" || os === "android" || /Mobi/.test(ua);

  return { os, browser, inApp, standalone, mobile, iosVersion };
}

/** Can this browser put SetHub on the home screen / dock at all? */
export function canInstallHere(env: InstallEnv, hasNativePrompt: boolean) {
  if (env.standalone || env.inApp) return false;
  if (hasNativePrompt) return true;
  if (env.os === "ios") {
    // Other iPhone browsers gained "Add to Home Screen" in iOS 16.4.
    return env.browser === "safari" || (env.iosVersion ?? 0) >= 1604;
  }
  if (env.os === "android") return ["chrome", "samsung", "edge", "firefox", "opera"].includes(env.browser);
  if (env.os === "mac" && env.browser === "safari") return true; // macOS Sonoma: File → Add to Dock
  return false; // desktop Chrome/Edge offer it via the native prompt above; Firefox desktop can't
}

/** Android only: an intent link that reopens this page in Chrome from an in-app browser. */
export function openInChromeHref(url: string) {
  const u = new URL(url);
  return `intent://${u.host}${u.pathname}${u.search}#Intent;scheme=${u.protocol.replace(":", "")};package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(url)};end`;
}
