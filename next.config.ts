import type { NextConfig } from "next";

const supabaseHost = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "")
  .replace("https://", "")
  .replace(/\/$/, "");

const nextConfig: NextConfig = {
  reactStrictMode: true,
  images: {
    remotePatterns: [
      ...(supabaseHost
        ? [{ protocol: "https" as const, hostname: supabaseHost, pathname: "/storage/v1/object/**" }]
        : []),
      // Free-licence photography on the public pages (see src/lib/photos.ts).
      { protocol: "https" as const, hostname: "images.unsplash.com", pathname: "/photo-**" },
    ],
    formats: ["image/avif", "image/webp"],
    minimumCacheTTL: 60 * 60 * 24 * 30,
  },
  experimental: { optimizePackageImports: [] },
  poweredByHeader: false,
  // Share images read their fonts and lock-up from src/app/og at request time;
  // without this, Vercel leaves those files out of the function (ENOENT).
  outputFileTracingIncludes: {
    "/opengraph-image": ["./src/app/og/**/*"],
    "/twitter-image": ["./src/app/og/**/*"],
    "/invite/[token]/opengraph-image": ["./src/app/og/**/*"],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
          // Clickjacking guard for modern browsers; a full script CSP needs nonces and is left for later.
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self' https://*.supabase.co https://accounts.google.com; object-src 'none'" },
        ],
      },
    ];
  },
};

export default nextConfig;
