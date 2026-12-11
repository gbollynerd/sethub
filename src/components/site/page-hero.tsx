import { Photo } from "@/components/site/photo";
import type { PhotoKey } from "@/lib/photos";

/** Shared top-of-page block for the public pages. */
export function PageHero({
  eyebrow, title, lead, photo, children,
}: {
  eyebrow: string;
  title: React.ReactNode;
  lead?: React.ReactNode;
  photo?: PhotoKey;
  children?: React.ReactNode;
}) {
  return (
    <section className="relative overflow-hidden border-b border-[var(--color-line)]">
      <div className="dot-grid pointer-events-none absolute inset-0 opacity-50 [mask-image:radial-gradient(ellipse_at_top_left,black,transparent_60%)]" />
      <div className={`relative mx-auto grid max-w-[76rem] gap-12 px-5 py-16 sm:px-8 sm:py-20 ${photo ? "lg:grid-cols-[1.1fr_0.9fr] lg:items-center" : ""}`}>
        <div className="animate-rise">
          <p className="t-eyebrow">{eyebrow}</p>
          <h1 className="t-hero mt-4 max-w-4xl text-balance">{title}</h1>
          {lead ? <p className="t-lead mt-6 max-w-2xl text-pretty">{lead}</p> : null}
          {children ? <div className="mt-8">{children}</div> : null}
        </div>
        {photo ? (
          <div className="animate-rise" style={{ animationDelay: "0.15s" }}>
            <Photo name={photo} priority data-static className="aspect-[5/4] shadow-[var(--shadow-lift)]" sizes="(min-width: 1024px) 40vw, 100vw" />
          </div>
        ) : null}
      </div>
    </section>
  );
}
