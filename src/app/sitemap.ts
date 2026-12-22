import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";

const PAGES = ["", "/features", "/who-is-sethub-for", "/why-sethub", "/why-building-sethub", "/about", "/faqs", "/talk-to-sales", "/privacy", "/terms", "/cookies", "/signup", "/login"];

export default function sitemap(): MetadataRoute.Sitemap {
  return PAGES.map((p) => ({ url: `${SITE.url}${p}`, changeFrequency: p ? "monthly" : "weekly", priority: p ? 0.6 : 1 }));
}
