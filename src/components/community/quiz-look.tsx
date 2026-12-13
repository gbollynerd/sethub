import { IconPoll, IconQuiz, IconSparkle } from "@/components/icons";

/**
 * One look and one vocabulary for quizzes everywhere: the colour and icon of
 * each type, and the short labels used on cards, the quiz page and the player.
 */

export type QuizKind = "quiz" | "trivia" | "survey";

export const QUIZ_THEME: Record<QuizKind, { label: string; from: string; to: string; ink: string; Icon: typeof IconQuiz }> = {
  // Flat colours, dark enough for white text to pass contrast (4.5:1 or better).
  quiz: { label: "Quiz", from: "#0B6E75", to: "#0B6E75", ink: "#FFFFFF", Icon: IconQuiz },
  trivia: { label: "Trivia", from: "#6544C9", to: "#6544C9", ink: "#FFFFFF", Icon: IconSparkle },
  survey: { label: "Survey", from: "#A84E16", to: "#A84E16", ink: "#FFFFFF", Icon: IconPoll },
};

export const themeOf = (kind: string | null | undefined) => QUIZ_THEME[(kind as QuizKind) in QUIZ_THEME ? (kind as QuizKind) : "quiz"];

const TZ = "Africa/Lagos";

/** "1:32" — minutes and seconds, for time taken. */
export function clock(secs: number) {
  const s = Math.max(0, Math.round(secs));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${r}` : `${m}:${r}`;
}

/** "5 min", "1 h 30 min", "45 s" — for time limits. */
export function duration(secs: number) {
  if (secs < 60) return `${secs} s`;
  const m = Math.round(secs / 60);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`;
}

/** "Fri 8pm", or "Fri 12 Dec, 8pm" when it's more than a week away. */
export function whenShort(iso: string) {
  const d = new Date(iso);
  const far = Math.abs(d.getTime() - Date.now()) > 6 * 86_400_000;
  const day = new Intl.DateTimeFormat("en-GB", { weekday: "short", ...(far ? { day: "numeric", month: "short" } : {}), timeZone: TZ }).format(d);
  const time = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone: TZ })
    .format(d).replace(":00", "").replace(" ", "").toLowerCase();
  return `${day}${far ? "," : ""} ${time}`;
}

/** "3rd", "11th", "22nd". */
export function ordinal(n: number) {
  const v = n % 100;
  if (v >= 11 && v <= 13) return `${n}th`;
  return `${n}${({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th"}`;
}

/** "Best 8/10", "Not played yet". */
export function bestLabel(best: number | null | undefined, max: number | null | undefined) {
  return best == null ? "Not played yet" : `Best ${Number(best)}/${Number(max ?? 0)}`;
}

/** The coloured header of a quiz card: its cover image if it has one, else the type's flat colour. */
export function QuizArt({
  kind,
  coverUrl,
  className = "",
  children,
}: {
  kind: string;
  coverUrl?: string | null;
  className?: string;
  /** Kept for existing callers; the art no longer draws an icon. */
  iconSize?: number;
  children?: React.ReactNode;
}) {
  const t = themeOf(kind);
  return (
    <div className={`relative overflow-hidden ${className}`} style={{ background: t.from, color: t.ink }}>
      {coverUrl ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={coverUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />
          {/* A flat shade so white text stays readable on any photo. */}
          <span aria-hidden="true" className="absolute inset-0 bg-black/50" />
        </>
      ) : null}
      <div className="relative">{children}</div>
    </div>
  );
}
