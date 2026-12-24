import type { Metadata, Viewport } from "next";
import { ConfirmHost } from "@/components/confirm-host";
import "./globals.css";
import { SITE } from "@/lib/site";
import { CookieBanner } from "@/components/consent/cookie-banner";
import { SiteAnalytics } from "@/components/site/site-analytics";

/**
 * Type (SetHub brand identity): Outfit for headings, Plus Jakarta Sans for body,
 * self-hosted from /public/fonts and declared in globals.css (with unicode
 * ranges so Yoruba and naira characters load only when used). Both Latin files
 * are preloaded for a fast first paint.
 */

export const metadata: Metadata = {
  // Share images and canonical links use the main domain.
  metadataBase: new URL(SITE.url),
  title: {
    default: "SetHub — Your set, all in one place",
    template: "%s · SetHub",
  },
  description:
    "SetHub gives each graduating class a private space to find classmates, celebrate birthdays, plan events, run elections and keep dues transparent. One account works for every school you attended.",
  applicationName: "SetHub",
  icons: {
    icon: [
      { url: "/icons/favicon.svg", type: "image/svg+xml" },
      { url: "/icons/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/icons/favicon-48.png", sizes: "48x48", type: "image/png" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
  appleWebApp: { capable: true, title: "SetHub", statusBarStyle: "default" },
  formatDetection: { telephone: false },
  keywords: [
    "alumni association", "old students association", "class set",
    "alumni platform Nigeria", "school reunion", "alumni dues",
  ],
  openGraph: {
    title: "SetHub — Your set, all in one place",
    siteName: "SetHub",
    description:
      "Find classmates, celebrate birthdays, plan events, run elections and keep dues transparent.",
    type: "website",
  },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  // Browser chrome (Safari's bars, Android's address bar) blends with the page.
  // It follows the device, live, like the page itself.
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f4ec" },
    { media: "(prefers-color-scheme: dark)", color: "#14141f" },
  ],
  colorScheme: "light dark",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        {/* Page colour before the stylesheet arrives, so neither theme flashes the other. */}
        <style>{"html{background:#f6f4ec}@media screen and (prefers-color-scheme:dark){html{background:#14141f}}"}</style>
        <link rel="preload" href="/fonts/plus-jakarta-sans/plus-jakarta-sans-latin-wght-normal.woff2" as="font" type="font/woff2" crossOrigin="" />
        <link rel="preload" href="/fonts/outfit/outfit-latin-wght-normal.woff2" as="font" type="font/woff2" crossOrigin="" />
      </head>
      <body>
        {children}
        <CookieBanner />
        <ConfirmHost />
        <SiteAnalytics />
      </body>
    </html>
  );
}
