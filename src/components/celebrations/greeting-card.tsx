import Link from "next/link";
import { designFor, occasionFor } from "@/lib/card-designs";

/** On-screen greeting card. Pure presentational — safe in server components. */
export function GreetingCard({
  design,
  occasion,
  message,
  from,
  fromHref,
  when,
  to,
  compact = false,
  clamp = false,
}: {
  design: string;
  occasion: string;
  message: string;
  from?: string | null;
  /** Link the signature to the sender's profile. */
  fromHref?: string | null;
  /** "2 days ago", shown after the signature. */
  when?: string | null;
  to?: string | null;
  compact?: boolean;
  /** Cut long messages to a few lines (the wall shows "Read more"). */
  clamp?: boolean;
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
      <p
        className={`relative mt-2 whitespace-pre-wrap break-words leading-relaxed ${compact ? "text-sm" : "text-[1.02rem]"} ${clamp ? "line-clamp-5" : ""}`}
      >
        {message}
      </p>
      {from ? (
        <p className="relative mt-3 text-xs font-semibold opacity-85">
          —{" "}
          {fromHref ? (
            <Link href={fromHref} className="underline-offset-2 hover:underline">{from}</Link>
          ) : (
            from
          )}
          {when ? <span className="font-normal opacity-80"> · {when}</span> : null}
        </p>
      ) : null}
    </div>
  );
}
