import type { Metadata, Viewport } from "next";
import { ConfirmHost } from "@/components/confirm-host";
import "./globals.css";
import { CookieBanner } from "@/components/consent/cookie-banner";

/**
 * Type: Manrope for everything, self-hosted from /public/fonts/manrope and
 * declared in globals.css (with unicode ranges so Yoruba and naira characters
 * load only when used). The Latin file is preloaded for a fast first paint.
 */

export const metadata: Metadata = {
  title: {
    default: "SetHub — the private home for your school set",
    template: "%s · SetHub",
  },
  description:
    "SetHub gives each graduating class a private space to find classmates, celebrate birthdays, plan events, run elections and keep dues transparent. One account works for every school you attended.",
  applicationName: "SetHub",
  icons: {
    icon: [{ url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
  appleWebApp: { capable: true, title: "SetHub", statusBarStyle: "default" },
  formatDetection: { telephone: false },
  keywords: [
    "alumni association", "old students association", "class set",
    "alumni platform Nigeria", "school reunion", "alumni dues",
  ],
  openGraph: {
    title: "SetHub — the private home for your school set",
    description:
      "Find classmates, celebrate birthdays, plan events, run elections and keep dues transparent.",
    type: "website",
  },
};

export const viewport: Viewport = {
  // Browser chrome (Safari's bars, Android's address bar) blends with the page.
  themeColor: "#f6f4ec",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preload" href="/fonts/manrope/manrope-latin-wght-normal.woff2" as="font" type="font/woff2" crossOrigin="" />
      </head>
      <body>
        {children}
        <CookieBanner />
        <ConfirmHost />
      </body>
    </html>
  );
}
