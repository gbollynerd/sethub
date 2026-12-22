import type { Metadata } from "next";
import { SITE } from "@/lib/site";

const IMAGE = { url: "/opengraph-image", width: 1200, height: 630, alt: "SetHub: your set, all in one place" };

/** Title, description, canonical address and share preview for a public page. */
export function pageMeta({
  path,
  title,
  description,
  absolute = false,
  index = true,
}: {
  path: string;
  title: string;
  description: string;
  /** Use the title as it is, without " · SetHub". */
  absolute?: boolean;
  index?: boolean;
}): Metadata {
  const shareTitle = absolute ? title : `${title} · ${SITE.name}`;
  return {
    title: absolute ? { absolute: title } : title,
    description,
    alternates: { canonical: path },
    openGraph: { title: shareTitle, description, url: path, siteName: SITE.name, type: "website", locale: "en_NG", images: [IMAGE] },
    twitter: { card: "summary_large_image", title: shareTitle, description, images: [IMAGE.url] },
    ...(index ? {} : { robots: { index: false, follow: true } }),
  };
}

/** Structured data for search engines. "<" is escaped so text can't close the script tag. */
export function jsonLd(data: Record<string, unknown>) {
  return { __html: JSON.stringify({ "@context": "https://schema.org", ...data }).replace(/</g, "\\u003c") };
}

export const SITE_GRAPH = {
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${SITE.url}/#organization`,
      name: SITE.name,
      url: SITE.url,
      logo: `${SITE.url}/icons/icon-512.png`,
      email: SITE.emails.hello,
      sameAs: [SITE.social.instagram.url, SITE.social.linkedin.url],
    },
    { "@type": "WebSite", "@id": `${SITE.url}/#website`, name: SITE.name, url: SITE.url, publisher: { "@id": `${SITE.url}/#organization` } },
    {
      "@type": "WebApplication",
      name: SITE.name,
      url: SITE.url,
      applicationCategory: "SocialNetworkingApplication",
      operatingSystem: "Any",
      description: "A private space for each graduating class: directory, birthdays, events, elections and dues.",
      offers: { "@type": "Offer", price: "0", priceCurrency: "NGN" },
      publisher: { "@id": `${SITE.url}/#organization` },
    },
  ],
};
