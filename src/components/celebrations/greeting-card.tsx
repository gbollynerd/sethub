import { designFor, occasionFor } from "@/lib/card-designs";

/** On-screen greeting card. Pure presentational — safe in server components. */
export function GreetingCard({
  design,
  occasion,
  message,
  from,
  to,
  compact = false,
}: {
  design: string;
  occasion: string;
  message: string;
  from?: string | null;
  to?: string | null;
  compact?: boolean;
}) {
  const d = designFor(design);
  const o = occasionFor(occasion);
  return (
    <div
      className={`relative overflow-hidden rounded-[var(--radius-lg)] shadow-sm ${compact ? "p-4" : "p-5 sm:p-6"}`}
      style={{ background: d.css, color: d.ink }}
    >
      <span className="pointer-events-none absolute -right-3 -top-4 select-none text-[4.5rem] opacity-25" aria-hidden="true">
        {d.motif}
      </span>
      <p className="font-display font-semibold uppercase tracking-[0.12em]" style={{ color: d.accent, fontSize: compact ? "0.68rem" : "0.74rem" }}>
        {o.headline}{to ? `, ${to.split(" ")[0]}` : ""}
      </p>
      <p className={`relative mt-2 whitespace-pre-wrap leading-relaxed ${compact ? "text-sm" : "text-[1.02rem]"}`}>{message}</p>
      {from ? <p className="relative mt-3 text-xs font-semibold opacity-85">— {from}</p> : null}
    </div>
  );
}
