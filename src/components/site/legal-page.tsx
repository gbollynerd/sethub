import { SITE } from "@/lib/site";

/** Layout for the privacy policy and terms: title, date, contents list, body. */
export function LegalPage({
  title, intro, sections, children,
}: {
  title: string;
  intro: React.ReactNode;
  sections: Array<{ id: string; title: string }>;
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto max-w-[72rem] px-5 py-14 sm:px-8">
      <p className="t-eyebrow">Legal</p>
      <h1 className="t-h1 mt-2">{title}</h1>
      <p className="mt-2 text-sm text-[var(--color-muted)]">Last updated {SITE.legalUpdated}</p>
      <div className="mt-6 max-w-[46rem] text-[1.02rem] leading-relaxed text-[var(--color-ink-2)]">{intro}</div>
      <div className="mt-10 grid gap-10 lg:grid-cols-[15rem_1fr]">
        <nav aria-label="Contents" className="lg:sticky lg:top-24 lg:self-start">
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-subtle)]">Contents</p>
          <ol className="mt-3 space-y-1.5 text-sm">
            {sections.map((s, i) => (
              <li key={s.id}>
                <a href={`#${s.id}`} className="text-[var(--color-muted)] hover:text-[var(--color-ink)]">{i + 1}. {s.title}</a>
              </li>
            ))}
          </ol>
        </nav>
        <article className="prose-legal max-w-[46rem]">{children}</article>
      </div>
    </div>
  );
}
