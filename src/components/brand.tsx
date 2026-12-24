import Link from "next/link";

/**
 * SetHub identity: the Set Seal. A disc with an H cut into it; what stays
 * joined is an S, so both letters of SetHub sit in one symbol. Paths are the
 * masters from the SetHub brand identity (assets/Logos). Never redraw them,
 * and never typeset "SetHub" next to the seal: use <Logo />, which carries the
 * outlined wordmark.
 */
export const SEAL_PATH =
  "M46 24A22 22 0 1 1 2 24A22 22 0 1 1 46 24ZM12 16A5 5 0 0 1 17 11H20V20H36V32A5 5 0 0 1 31 37H28V28H12ZM29.5 11H34.5A1.5 1.5 0 0 1 36 12.5V16H28V12.5A1.5 1.5 0 0 1 29.5 11ZM12 32H20V35.5A1.5 1.5 0 0 1 18.5 37H13.5A1.5 1.5 0 0 1 12 35.5Z";

/** The favicon cut, hinted to the 16 px grid. Used below 24 px. */
const SEAL_PATH_16 =
  "M16 8A8 8 0 1 1 0 8A8 8 0 1 1 16 8ZM4 4.5A1.5 1.5 0 0 1 5.5 3H7V6H12V11.5A1.5 1.5 0 0 1 10.5 13H9V10H4ZM9 3H12V5H9Z M4 11H7V13H4Z";

/** Outlined Outfit SemiBold wordmark, with the t's crossbar running into the H. */
const WORDMARK_PATH =
  "M276 10Q191 10 130.5-19Q70-48 21-106L111-196Q142-155 183-132.5Q224-110 283-110Q336-110 367.5-131Q399-152 399-189Q399-221 381-241Q363-261 333.5-275Q304-289 268.5-300.5Q233-312 197.5-327Q162-342 132.5-364.5Q103-387 85-422.5Q67-458 67-512Q67-576 98-621Q129-666 183-690Q237-714 305-714Q377-714 435-687Q493-660 530-617L440-527Q409-561 376.5-577Q344-593 303-593Q256-593 229-575Q202-557 202-523Q202-494 220-476Q238-458 267.5-445Q297-432 332.5-420Q368-408 403.5-393Q439-378 468.5-354Q498-330 516-292.5Q534-255 534-200Q534-102 465-46Q396 10 276 10M846 10Q770 10 711-22.5Q652-55 617.5-112Q583-169 583-242Q583-314 616.5-370.5Q650-427 708-460.5Q766-494 837-494Q907-494 960.5-462.5Q1014-431 1044.5-376.5Q1075-322 1075-253Q1075-240 1073.5-226.5Q1072-213 1068-196L715-195Q719-180 726-168Q742-135 773-117.5Q804-100 845-100Q882-100 912-112.5Q942-125 964-150L1041-73Q1006-32 955.5-11Q905 10 846 10M715-293L949-294Q945-311 939-325Q925-354 899.5-369.5Q874-385 837-385Q798-385 769-367.5Q740-350 725-319Q719-307 715-293M1346 0L1215 0L1215-368L1102-368L1102-483L1215-483L1215-684L1346-684L1346-483L1459-483L1459-368L1346-368M1671 0L1535 0L1535-703L1671-703L1671-423L1976-423L1976-703L2112-703L2112 0L1976 0L1976-303L1671-303M2436 10Q2372 10 2322.5-17Q2273-44 2245-92Q2217-140 2217-203L2217-483L2349-483L2349-206Q2349-176 2359-154.5Q2369-133 2389-122Q2409-111 2436-111Q2477-111 2500-136Q2523-161 2523-206L2523-483L2654-483L2654-203Q2654-139 2626.5-91Q2599-43 2549.5-16.5Q2500 10 2436 10M3014 10Q2962 10 2920-12Q2895-25 2876-44L2876 0L2746 0L2746-723L2877-723L2877-441Q2896-460 2921-472Q2963-493 3014-493Q3081-493 3134-460Q3187-427 3217.5-370Q3248-313 3248-241Q3248-170 3217.5-113Q3187-56 3134-23Q3081 10 3014 10M2992-111Q3028-111 3055.5-127.5Q3083-144 3098.5-173.5Q3114-203 3114-242Q3114-280 3098.5-309.5Q3083-339 3055-355.5Q3027-372 2991-372Q2955-372 2927.5-355.5Q2900-339 2884.5-309.5Q2869-280 2869-242Q2869-203 2884.5-173.5Q2900-144 2928-127.5Q2956-111 2992-111M1457 -483H1537V-368H1457Z";

type SealTone = "teal" | "cream" | "ink";
const TONE: Record<SealTone, string> = {
  teal: "var(--color-brand-logo)",
  cream: "var(--color-cream)",
  ink: "var(--color-ink)",
};

/**
 * The Set Seal on its own.
 * - `variant="seal"` (default): the disc in teal, cream or ink; the S is cut
 *   through, so the ground shows.
 * - `variant="tile"`: the app icon — a teal tile with a cream seal at 62 %.
 */
export function LogoMark({
  size = 32,
  tone = "teal",
  variant = "seal",
  className,
}: {
  size?: number;
  tone?: SealTone;
  variant?: "seal" | "tile";
  className?: string;
}) {
  if (variant === "tile") {
    return (
      <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" className={className}>
        <rect width="48" height="48" rx="11" fill="var(--color-brand-logo)" />
        <g transform="translate(24 24) scale(0.62) translate(-24 -24)">
          <path d={SEAL_PATH} fill="var(--color-cream)" fillRule="evenodd" />
        </g>
      </svg>
    );
  }
  if (size < 24) {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" className={className}>
        <path d={SEAL_PATH_16} fill={TONE[tone]} fillRule="evenodd" />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="2 2 44 44" aria-hidden="true" className={className}>
      <path d={SEAL_PATH} fill={TONE[tone]} fillRule="evenodd" />
    </svg>
  );
}

/** The wordmark alone, in ink (or cream on teal and ink grounds). */
export function Wordmark({ height = 20, tone = "ink" }: { height?: number; tone?: "ink" | "cream" }) {
  const width = (height * 3227) / 733;
  return (
    <svg width={width} height={height} viewBox="21 -723 3227 733" aria-hidden="true">
      <path d={WORDMARK_PATH} fill={tone === "cream" ? "var(--color-cream)" : "var(--color-ink)"} />
    </svg>
  );
}

/**
 * The horizontal lock-up: seal = 1.5 × cap height, gap = 0.28 × seal.
 * On ink or teal grounds pass `ground` for a cream wordmark (the seal turns
 * cream on teal and stays teal on ink).
 */
export function Logo({
  compact = false,
  href = "/app",
  ground = "light",
}: {
  compact?: boolean;
  href?: string;
  ground?: "light" | "ink" | "teal";
}) {
  const cap = compact ? 15 : 17;
  const seal = Math.round(cap * 1.5);
  const wordHeight = Math.round((cap * 733) / 703);
  return (
    <Link href={href} aria-label="SetHub" className="inline-flex items-center" style={{ gap: Math.round(seal * 0.28) }}>
      <LogoMark size={seal} tone={ground === "teal" ? "cream" : "teal"} />
      <Wordmark height={wordHeight} tone={ground === "light" ? "ink" : "cream"} />
    </Link>
  );
}
