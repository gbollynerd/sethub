import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { FormErrorBanner } from "@/components/form-error-banner";
import { initials, tintFor } from "@/lib/format";
import { Icon, IconArrow } from "@/components/icons";

/* ── Layout primitives ──────────────────────────────────────────────────── */

// `eyebrow` is accepted but not shown: in the app the top bar already names the
// set, so there's no small-caps label over the heading (Unvibe rule 2).
function PageHeaderBlock({
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <header className="page-header mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="t-h1 text-balance">{title}</h1>
        {description ? (
          <p className="t-lead mt-2 max-w-2xl">{description}</p>
        ) : null}
      </div>
      {action ? <div className="flex flex-wrap gap-2 sm:shrink-0">{action}</div> : null}
    </header>
  );
}

/** Page title block plus the banner for a failed save. */
export function PageHeader(props: Parameters<typeof PageHeaderBlock>[0]) {
  return (
    <>
      <PageHeaderBlock {...props} />
      <Suspense fallback={null}>
        <FormErrorBanner />
      </Suspense>
    </>
  );
}

export function SectionHeader({
  title,
  hint,
  href,
  linkLabel = "See all",
}: {
  title: string;
  hint?: string;
  href?: string;
  linkLabel?: string;
}) {
  return (
    <div className="mb-4 flex items-baseline justify-between gap-3">
      <div className="min-w-0">
        <h2 className="t-h3">{title}</h2>
        {hint ? <p className="mt-0.5 text-sm text-[var(--color-subtle)]">{hint}</p> : null}
      </div>
      {href ? (
        <Link
          href={href}
          className="group -my-2 inline-flex min-h-11 shrink-0 items-center gap-1.5 py-2 text-sm font-semibold text-[var(--color-ink)] underline decoration-[var(--color-brand)] decoration-2 underline-offset-4 hover:decoration-[var(--color-ink)]"
        >
          {linkLabel}
          <IconArrow size={15} className="transition-transform group-hover:translate-x-0.5" />
        </Link>
      ) : null}
    </div>
  );
}

export function Card({
  children,
  className = "",
  as: As = "div",
}: {
  children: ReactNode;
  className?: string;
  as?: "div" | "section" | "article" | "li";
}) {
  return <As className={`card p-5 sm:p-6 ${className}`}>{children}</As>;
}

export function EmptyState({
  icon = "sparkle",
  title,
  description,
  action,
}: {
  icon?: string;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="card-tint flex flex-col items-center justify-center gap-3 px-6 py-14 text-center">
      <span className="grid h-14 w-14 place-items-center rounded-full bg-[var(--color-brand-soft)] text-[var(--color-brand-dark)]">
        <Icon name={icon} size={26} />
      </span>
      <h3 className="t-h3">{title}</h3>
      {description ? (
        <p className="max-w-sm text-sm leading-relaxed text-[var(--color-muted)]">{description}</p>
      ) : null}
      {action ? <div className="mt-1">{action}</div> : null}
    </div>
  );
}

/* ── Data display ───────────────────────────────────────────────────────── */

export function StatTile({
  label,
  value,
  sub,
  icon,
  tone = "default",
  href,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  icon?: string;
  tone?: "default" | "brand" | "positive" | "caution" | "critical" | "info";
  href?: string;
}) {
  const tones: Record<string, string> = {
    default: "bg-[var(--color-surface-2)] text-[var(--color-muted)]",
    brand: "bg-[var(--color-brand-soft)] text-[var(--color-brand-dark)]",
    positive: "bg-[var(--color-positive-soft)] text-[var(--color-positive-ink)]",
    caution: "bg-[var(--color-caution-soft)] text-[var(--color-caution-ink)]",
    critical: "bg-[var(--color-critical-soft)] text-[var(--color-critical-ink)]",
    info: "bg-[var(--color-info-soft)] text-[var(--color-info-ink)]",
  };

  const body = (
    <>
      <div className="flex items-start justify-between gap-2 sm:gap-3">
        {/* Smaller and tighter on phones so words like OUTSTANDING fit beside the icon. */}
        <p
          lang="en"
          className="min-w-0 text-[0.68rem] font-semibold uppercase tracking-[0.04em] text-[var(--color-subtle)] [hyphens:auto] [overflow-wrap:normal] sm:text-[0.78rem] sm:tracking-[0.09em]"
        >
          {label}
        </p>
        {icon ? (
          <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full sm:h-9 sm:w-9 ${tones[tone]}`}>
            <Icon name={icon} size={18} />
          </span>
        ) : null}
      </div>
      <p className="tabular mt-3 font-display text-[1.85rem] leading-none tracking-tight text-[var(--color-ink)]">
        {value}
      </p>
      {sub ? <p className="mt-2 text-sm text-[var(--color-muted)]">{sub}</p> : null}
    </>
  );

  const cls = "card card-hover block p-5";
  return href ? (
    <Link href={href} className={cls}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

export function Avatar({
  name,
  src,
  size = 40,
  ring = false,
  href,
}: {
  name?: string | null;
  src?: string | null;
  size?: number;
  ring?: boolean;
  /** When set, the avatar links to this profile. */
  href?: string | null;
}) {
  const color = tintFor(name ?? "sethub");
  const style = { width: size, height: size, fontSize: Math.max(11, size * 0.36) };

  const face = src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={name ?? "Member"}
      style={style}
      className={`shrink-0 rounded-full bg-[var(--color-logo-plate)] object-cover ${ring ? "ring-2 ring-[var(--color-surface)]" : ""}`}
    />
  ) : (
    <span
      aria-hidden="true"
      style={{ ...style, "--avatar": color } as React.CSSProperties}
      className={`avatar-tint grid shrink-0 place-items-center rounded-full font-display font-semibold ${
        ring ? "ring-2 ring-[var(--color-surface)]" : ""
      }`}
    >
      {initials(name)}
    </span>
  );

  if (!href) return face;
  return (
    <Link href={href} aria-label={`${name ?? "Member"}'s profile`} className="shrink-0 rounded-full transition hover:opacity-85">
      {face}
    </Link>
  );
}

/** A person's name that opens their profile. */
export function PersonLink({
  href,
  children,
  className = "",
}: {
  href?: string | null;
  children: ReactNode;
  className?: string;
}) {
  if (!href) return <span className={className}>{children}</span>;
  return (
    <Link href={href} className={`hover:underline ${className}`}>
      {children}
    </Link>
  );
}

/** Profile URL from a membership id, or from a user id via the /people/u redirect. */
export function profileHref(setId: string, ids: { membershipId?: string | null; userId?: string | null }) {
  if (ids.membershipId) return `/s/${setId}/people/${ids.membershipId}`;
  if (ids.userId) return `/s/${setId}/people/u/${ids.userId}`;
  return null;
}

export function Progress({
  value,
  max = 100,
  tone = "brand",
  height = 8,
  label,
}: {
  value: number;
  max?: number;
  tone?: "brand" | "positive" | "caution" | "critical";
  height?: number;
  label?: string;
}) {
  const pctValue = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  const colors: Record<string, string> = {
    brand: "var(--color-brand)",
    positive: "var(--color-positive)",
    caution: "var(--color-caution)",
    critical: "var(--color-critical)",
  };
  return (
    <div>
      {label ? (
        <div className="mb-1.5 flex items-baseline justify-between text-xs font-semibold text-[var(--color-muted)]">
          <span>{label}</span>
          <span className="tabular">{pctValue.toFixed(0)}%</span>
        </div>
      ) : null}
      <div
        className="w-full overflow-hidden rounded-full bg-[var(--color-line)]"
        style={{ height }}
        role="progressbar"
        aria-label={label ?? "Progress"}
        aria-valuenow={Math.round(pctValue)}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div
          className="bar-grow h-full rounded-full"
          style={{ width: `${pctValue}%`, background: colors[tone] }}
        />
      </div>
    </div>
  );
}

export function Badge({
  children,
  tone = "default",
  icon,
}: {
  children: ReactNode;
  tone?: "default" | "brand" | "positive" | "caution" | "critical" | "info" | "plum";
  icon?: string;
}) {
  const map: Record<string, string> = {
    default: "chip",
    brand: "chip chip-brand",
    positive: "chip chip-positive",
    caution: "chip chip-caution",
    critical: "chip chip-critical",
    info: "chip chip-info",
    plum: "chip chip-plum",
  };
  return (
    <span className={map[tone]}>
      {icon ? <Icon name={icon} size={13} className="shrink-0" /> : null}
      <span className="truncate">{children}</span>
    </span>
  );
}

export type TableHeader = {
  key: string;
  content: ReactNode;
  sort?: "ascending" | "descending" | "none";
};

export function Table({
  headers,
  children,
  dense = false,
}: {
  /** Plain labels, or { key, content, sort } for a header with its own control (e.g. a sort link). */
  headers: Array<string | TableHeader>;
  children: ReactNode;
  dense?: boolean;
}) {
  return (
    <div className="card overflow-hidden p-0">
      <div className="scroll-slim overflow-x-auto" role="region" aria-label="Table" tabIndex={0}>
        <table className="w-full min-w-[38rem] border-collapse text-sm">
          <thead>
            <tr className="border-b border-[var(--color-line)] bg-[var(--color-surface-2)]">
              {headers.map((h) => {
                const head = typeof h === "string" ? { key: h, content: h } : h;
                return (
                  <th
                    key={head.key}
                    aria-sort={head.sort}
                    className={`whitespace-nowrap px-4 text-left text-[0.72rem] font-semibold uppercase tracking-[0.1em] text-[var(--color-subtle)] ${
                      dense ? "py-2.5" : "py-3.5"
                    }`}
                  >
                    {head.content}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>{children}</tbody>
        </table>
      </div>
    </div>
  );
}

export function Td({
  children,
  className = "",
  colSpan,
}: {
  children: ReactNode;
  className?: string;
  colSpan?: number;
}) {
  return (
    <td colSpan={colSpan} className={`px-4 py-3.5 align-middle ${className}`}>
      {children}
    </td>
  );
}

export function Tr({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <tr className={`border-b border-[var(--color-line)] last:border-0 hover:bg-[var(--color-surface-2)] ${className}`}>
      {children}
    </tr>
  );
}

/* ── Charts (dependency-free SVG) ───────────────────────────────────────── */

const CHART_COLORS = [
  "var(--color-chart-1)", "var(--color-plum)", "var(--color-positive)", "var(--color-caution)",
  "var(--color-info)", "#B5539C", "#3C7A6B", "#C4622D",
];

export function Donut({
  data,
  size = 168,
  thickness = 22,
  centerLabel,
  centerValue,
}: {
  data: Array<{ label: string; value: number; color?: string }>;
  size?: number;
  thickness?: number;
  centerLabel?: string;
  centerValue?: string;
}) {
  const total = data.reduce((s, d) => s + Math.max(0, d.value), 0);
  const r = (size - thickness) / 2;
  const c = 2 * Math.PI * r;
  let offset = 0;

  return (
    <div className="flex flex-wrap items-center gap-6">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="shrink-0">
        <circle
          cx={size / 2} cy={size / 2} r={r}
          fill="none" stroke="var(--color-line)" strokeWidth={thickness}
        />
        {total > 0 &&
          data.map((d, i) => {
            const frac = Math.max(0, d.value) / total;
            const dash = frac * c;
            const el = (
              <circle
                key={d.label}
                cx={size / 2} cy={size / 2} r={r}
                fill="none"
                stroke={d.color ?? CHART_COLORS[i % CHART_COLORS.length]}
                strokeWidth={thickness}
                strokeDasharray={`${dash} ${c - dash}`}
                strokeDashoffset={-offset}
                strokeLinecap="butt"
                transform={`rotate(-90 ${size / 2} ${size / 2})`}
              />
            );
            offset += dash;
            return el;
          })}
        {centerValue ? (
          <>
            <text
              x="50%" y="47%" textAnchor="middle"
              className="font-display"
              style={{ fontSize: size * 0.15, fontWeight: 600, fill: "var(--color-ink)" }}
            >
              {centerValue}
            </text>
            <text
              x="50%" y="61%" textAnchor="middle"
              style={{ fontSize: size * 0.075, fill: "var(--color-subtle)" }}
            >
              {centerLabel}
            </text>
          </>
        ) : null}
      </svg>
      <ul className="min-w-0 flex-1 space-y-2">
        {data.map((d, i) => (
          <li key={d.label} className="flex items-center gap-2.5 text-sm">
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ background: d.color ?? CHART_COLORS[i % CHART_COLORS.length] }}
            />
            <span className="min-w-0 flex-1 truncate text-[var(--color-muted)]">{d.label}</span>
            <span className="tabular font-semibold">
              {total > 0 ? ((d.value / total) * 100).toFixed(0) : 0}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function BarPair({
  data,
  height = 190,
  formatValue = (n: number) => String(n),
}: {
  data: Array<{ label: string; a: number; b: number }>;
  height?: number;
  formatValue?: (n: number) => string;
}) {
  const max = Math.max(1, ...data.flatMap((d) => [d.a, d.b]));
  return (
    <div>
      <div className="flex items-end gap-3 sm:gap-4" style={{ height }}>
        {data.map((d) => (
          <div key={d.label} className="flex h-full min-w-0 flex-1 flex-col items-center gap-1.5">
            <div className="flex min-h-0 w-full flex-1 items-end justify-center gap-1">
              <div
                className="group relative w-1/2 max-w-[26px] rounded-t-md bg-[var(--color-brand)] transition-all"
                style={{ height: `${(d.a / max) * 100}%`, minHeight: d.a > 0 ? 4 : 0 }}
                title={`Income ${formatValue(d.a)}`}
              />
              <div
                className="w-1/2 max-w-[26px] rounded-t-md bg-[var(--color-plum)] opacity-70"
                style={{ height: `${(d.b / max) * 100}%`, minHeight: d.b > 0 ? 4 : 0 }}
                title={`Expense ${formatValue(d.b)}`}
              />
            </div>
            <span className="w-full truncate text-center text-[0.68rem] font-semibold text-[var(--color-subtle)]">
              {d.label}
            </span>
          </div>
        ))}
      </div>
      <div className="mt-4 flex items-center gap-5 text-xs font-semibold text-[var(--color-muted)]">
        <span className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-[var(--color-brand)]" /> Income
        </span>
        <span className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-[var(--color-plum)] opacity-70" /> Expenses
        </span>
      </div>
    </div>
  );
}

export function Sparkline({
  points,
  width = 220,
  height = 56,
  color = "var(--color-brand)",
}: {
  points: number[];
  width?: number;
  height?: number;
  color?: string;
}) {
  if (points.length < 2) return null;
  const max = Math.max(...points);
  const min = Math.min(...points);
  const span = max - min || 1;
  const step = width / (points.length - 1);
  const path = points
    .map((p, i) => `${i === 0 ? "M" : "L"}${(i * step).toFixed(1)},${(height - ((p - min) / span) * height).toFixed(1)}`)
    .join(" ");

  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="overflow-visible">
      <path d={`${path} L${width},${height} L0,${height} Z`} fill={color} opacity={0.1} />
      <path d={path} fill="none" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * A labelled chip for where someone belonged in school — "House · Blue",
 * "Hostel · Moremi Hall", "Department · Computer Science" — so a list of
 * names never leaves people guessing which is which.
 */
export function AffiliationChip({
  kind,
  name,
  color,
  detail,
}: {
  kind: "house" | "hostel" | "department";
  name: string;
  /** House colour, shown as a dot. */
  color?: string | null;
  /** e.g. a hostel room number. */
  detail?: string | null;
}) {
  const label = kind === "house" ? "House" : kind === "hostel" ? "Hostel" : "Department";
  const tone = kind === "department" ? "chip chip-plum" : "chip";
  return (
    <span className={`${tone} max-w-full`} title={`${label}: ${name}${detail ? ` · ${detail}` : ""}`}>
      <span className="shrink-0 text-[0.6rem] font-semibold uppercase tracking-[0.1em]">{label}</span>
      {kind === "house" && color ? (
        <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-[var(--color-line-strong)]" style={{ background: color }} />
      ) : kind === "hostel" ? (
        <Icon name="home" size={12} className="shrink-0" />
      ) : null}
      <span className="truncate text-[var(--color-ink-2)]">{name}{detail ? ` · ${detail}` : ""}</span>
    </span>
  );
}
