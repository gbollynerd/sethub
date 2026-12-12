import type { Metadata, Viewport } from "next";
import { ConfirmHost } from "@/components/confirm-host";
import localFont from "next/font/local";
import "./globals.css";
import { CookieBanner } from "@/components/consent/cookie-banner";

/**
 * Self-hosted variable fonts. Outfit carries the display voice (tight,
 * geometric, confident); Plus Jakarta Sans handles body copy. Shipping them
 * ourselves keeps the first paint fast and avoids a third-party request.
 */
const outfit = localFont({
  src: "./fonts/outfit-variable.woff2",
  variable: "--font-outfit",
  display: "swap",
  weight: "100 900",
  fallback: ["ui-sans-serif", "system-ui", "sans-serif"],
});

const jakarta = localFont({
  src: "./fonts/plus-jakarta-sans-variable.woff2",
  variable: "--font-jakarta",
  display: "swap",
  weight: "200 800",
  fallback: ["ui-sans-serif", "system-ui", "sans-serif"],
});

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
    <html lang="en" className={`${outfit.variable} ${jakarta.variable}`}>
      <body>
        {children}
        <CookieBanner />
        <ConfirmHost />
      </body>
    </html>
  );
}
