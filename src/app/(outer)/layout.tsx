import { SiteHeader } from "@/components/site/site-header";
import { SiteFooter } from "@/components/site/site-footer";

/** Every public page — home included — shares this header and footer. */
export default function OuterLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:rounded-full focus:bg-[var(--color-inverse)] focus:px-4 focus:py-2 focus:text-[var(--color-on-inverse)]">
        Skip to content
      </a>
      {/* Without JavaScript, show scroll-reveal content straight away. */}
      <noscript>
        <style>{`.reveal{opacity:1!important;transform:none!important}`}</style>
      </noscript>
      <SiteHeader />
      <main id="main" className="flex-1 overflow-x-clip">{children}</main>
      <SiteFooter />
    </div>
  );
}
