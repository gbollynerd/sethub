import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { CARD_FRONTS, fitSize, occasionFor, readDesign, type CardContext, type CardWords } from "@/lib/card-designs";

const FONT = { display: "var(--font-display)", body: "var(--font-sans)", hand: "var(--font-hand)" } as const;

/** Words laid over a drawing, in the drawing's own units. */
export function Words({ items, width, height, tilt = 0 }: { items: CardWords[]; width: number; height: number; tilt?: number }) {
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="absolute inset-0 h-full w-full" aria-hidden="true">
      <g transform={tilt ? `rotate(${tilt} ${width / 2} ${height / 2})` : undefined}>
        {items.map((w, i) => (
          // The space keeps the lines apart when the text is read or copied.
          <Fragment key={i}>
          <text
            x={w.x} y={w.y} fill={w.fill} textAnchor={w.anchor ?? "middle"}
            style={{ fontFamily: FONT[w.font ?? "display"], fontSize: fitSize(w), fontWeight: w.weight ?? 600, letterSpacing: w.spacing ?? 0 }}
          >
            {w.text}
          </text>{" "}
          </Fragment>
        ))}
      </g>
    </svg>
  );
}

/** The front of a card. The caller names it for screen readers. */
export function CardFront({ front, context, className = "" }: { front: string; context: CardContext; className?: string }) {
  const f = CARD_FRONTS[front];
  return (
    <span className={`relative block aspect-[3/4] w-full overflow-hidden rounded-[6px] ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/cards/${f.key}.svg`} alt="" loading="lazy" decoding="async" draggable={false} className="absolute inset-0 h-full w-full" />
      <Words items={f.words(context)} width={360} height={480} tilt={f.tilt} />
    </span>
  );
}

/** The page inside a card. Paper stays paper in the dark theme. */
export function CardInside({ spine, children, className = "" }: { spine: string; children: ReactNode; className?: string }) {
  return (
    <div className={`theme-paper flex min-h-full flex-col rounded-[6px] bg-[#fffdf6] px-5 pb-5 pt-6 sm:px-6 ${className}`} style={{ borderLeft: `10px solid ${spine}` }}>
      {children}
    </div>
  );
}

/** What was written, and by whom. */
export function CardMessage({
  design, occasion, message, from, fromHref, when,
}: {
  design: string;
  occasion: string;
  message: string;
  from: string;
  /** Link the signature to the sender's profile. */
  fromHref?: string | null;
  when?: string | null;
}) {
  const { front, ink } = readDesign(design, occasion);
  return (
    <CardInside spine={front.spine}>
      <p className="whitespace-pre-wrap break-words text-[1.35rem] leading-[1.5]" style={{ fontFamily: "var(--font-hand)", color: ink }}>{message}</p>
      <div className="mt-auto pt-6">
        <p className="break-words text-[1.4rem] font-bold leading-tight" style={{ fontFamily: "var(--font-hand)", color: ink }}>
          {fromHref ? <Link href={fromHref} className="underline-offset-4 hover:underline">{from}</Link> : from}
        </p>
        {when ? <p className="mt-1.5 text-xs text-[var(--color-muted)]">{occasionFor(occasion).label} · {when}</p> : null}
      </div>
    </CardInside>
  );
}

/** A sealed airmail envelope. */
export function Envelope({ to, set, from, className = "" }: { to: string; set: string; from: string; className?: string }) {
  const hand = { font: "hand", anchor: "start", fill: "#1b2f6b" } as const;
  return (
    <span className={`relative block aspect-[3/2] w-full ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/cards/envelope.svg" alt="" draggable={false} className="absolute inset-0 h-full w-full" />
      <Words
        width={330} height={220}
        items={[
          { ...hand, x: 34, y: 126, size: 27, weight: 700, max: 268, text: to },
          { ...hand, x: 34, y: 158, size: 20, weight: 400, max: 268, text: set },
          { ...hand, x: 34, y: 186, size: 17, weight: 400, max: 268, text: `From ${from}` },
        ]}
      />
    </span>
  );
}
