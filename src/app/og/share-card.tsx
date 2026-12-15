import { readFile } from "node:fs/promises";
import { join } from "node:path";

/**
 * The SetHub share card (brand book: OGShareImage), 1200 × 630.
 * Cream ground, lock-up top left, a brand-strong eyebrow, one Outfit headline
 * (two lines at most), a line of context, and a teal panel on the right with the
 * seal cropped off the corner. Set cards add the class year as a big ink
 * numeral on the panel ("’08").
 */
export const SHARE_SIZE = { width: 1200, height: 630 };

const SEAL =
  "M46 24A22 22 0 1 1 2 24A22 22 0 1 1 46 24ZM12 16A5 5 0 0 1 17 11H20V20H36V32A5 5 0 0 1 31 37H28V28H12ZM29.5 11H34.5A1.5 1.5 0 0 1 36 12.5V16H28V12.5A1.5 1.5 0 0 1 29.5 11ZM12 32H20V35.5A1.5 1.5 0 0 1 18.5 37H13.5A1.5 1.5 0 0 1 12 35.5Z";

const svgUri = (body: string, viewBox: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">${body}</svg>`)}`;

export async function loadShareAssets() {
  const dir = join(process.cwd(), "src/app/og");
  const [outfit, jakarta500, jakarta600, lockup] = await Promise.all([
    readFile(join(dir, "outfit-600.woff")),
    readFile(join(dir, "jakarta-500.woff")),
    readFile(join(dir, "jakarta-600.woff")),
    readFile(join(dir, "lockup-cream-bg.svg"), "utf8"),
  ]);
  return {
    lockup,
    fonts: [
      { name: "Outfit", data: outfit, weight: 600 as const, style: "normal" as const },
      { name: "Jakarta", data: jakarta500, weight: 500 as const, style: "normal" as const },
      { name: "Jakarta", data: jakarta600, weight: 600 as const, style: "normal" as const },
    ],
  };
}

/** Splits a headline into at most two balanced lines (the renderer mis-spaces wrapped tracked text). */
export function twoLines(text: string, maxChars = 22): string[] {
  const words = text.trim().split(/\s+/);
  if (text.length <= maxChars) return [text];
  let best = [text];
  let bestScore = Infinity;
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(" ");
    const b = words.slice(i).join(" ");
    const score = Math.max(a.length, b.length);
    if (score < bestScore) {
      bestScore = score;
      best = [a, b];
    }
  }
  return best;
}

export function ShareCard({
  lockup,
  eyebrow,
  headline,
  context,
  year,
}: {
  lockup: string;
  eyebrow: string;
  headline: string[];
  context: string;
  /** Two-digit class year for the panel, e.g. "08". */
  year?: string;
}) {
  const longest = Math.max(...headline.map((l) => l.length));
  const size = longest > 24 ? 54 : longest > 18 ? 62 : 68;
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", background: "#F6F4EC" }}>
      <div style={{ flex: 1, display: "flex", flexDirection: "column", padding: "64px 72px", minWidth: 0 }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`data:image/svg+xml;utf8,${encodeURIComponent(lockup)}`} width={239} height={55} alt="" />
        <div style={{ flex: 1 }} />
        <div style={{ fontFamily: "Jakarta", fontWeight: 600, fontSize: 22, color: "#077279" }}>{eyebrow}</div>
        <div
          style={{
            marginTop: 14,
            display: "flex",
            flexDirection: "column",
            fontFamily: "Outfit",
            fontWeight: 600,
            fontSize: size,
            lineHeight: 1.05,
            letterSpacing: -1.2,
            color: "#1B1B2F",
          }}
        >
          {headline.map((line) => (
            <span key={line}>{line}</span>
          ))}
        </div>
        <div
          style={{
            marginTop: 26,
            fontFamily: "Jakarta",
            fontWeight: 500,
            fontSize: 22,
            color: "#5F616B",
            maxWidth: year ? 560 : 640,
            lineHeight: 1.35,
          }}
        >
          {context}
        </div>
      </div>
      <div style={{ width: 380, height: "100%", display: "flex", position: "relative", overflow: "hidden", background: "#0898A0" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={svgUri(`<path d="${SEAL}" fill="#F6F4EC" fill-rule="evenodd"/>`, "2 2 44 44")}
          width={520}
          height={520}
          alt=""
          style={{ position: "absolute", top: year ? -250 : -170, left: 40 }}
        />
        {year ? (
          <div
            style={{
              position: "absolute",
              left: 44,
              bottom: 36,
              fontFamily: "Outfit",
              fontWeight: 600,
              fontSize: 190,
              lineHeight: 1,
              letterSpacing: -6,
              color: "#1B1B2F",
            }}
          >
            {`’${year}`}
          </div>
        ) : null}
      </div>
    </div>
  );
}
