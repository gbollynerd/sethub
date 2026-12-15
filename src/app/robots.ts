import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";

/** Public pages are open to search engines; members' areas and invites are not. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/app", "/s/", "/account", "/platform", "/onboarding", "/invite/", "/print", "/lab", "/api/"] }],
    sitemap: `${SITE.url}/sitemap.xml`,
  };
}
