import { IconPoll, IconQuiz, IconSparkle } from "@/components/icons";

/**
 * One look and one vocabulary for quizzes everywhere: the colour and icon of
 * each type, and the short labels used on cards, the quiz page and the player.
 */

export type QuizKind = "quiz" | "trivia" | "survey";

export const QUIZ_THEME: Record<QuizKind, { label: string; from: string; to: string; ink: string; Icon: typeof IconQuiz }> = {
  quiz: { label: "Quiz", from: "#0898A0", to: "#0B6E8A", ink: "#E8FAFA", Icon: IconQuiz },
  trivia: { label: "Trivia", from: "#7A5AF8", to: "#C2418F", ink: "#F6F0FF", Icon: IconSparkle },
  survey: { label: "Survey", from: "#E8A317", to: "#D9622B", ink: "#FFF7E6", Icon: IconPoll },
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

/** The coloured header of a quiz card: cover image if there is one, else the type's gradient and icon. */
export function QuizArt({
  kind,
  coverUrl,
  className = "",
  iconSize = 34,
  children,
}: {
  kind: string;
  coverUrl?: string | null;
  className?: string;
  iconSize?: number;
  children?: React.ReactNode;
}) {
  const t = themeOf(kind);
  const Icon = t.Icon;
  return (
    <div
      className={`relative overflow-hidden ${className}`}
      style={{ background: `linear-gradient(135deg, ${t.from}, ${t.to})`, color: t.ink }}
    >
      {coverUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={coverUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <>
          {/* Soft shapes so a card without a photo still has character. */}
          <span aria-hidden="true" className="absolute -right-6 -top-8 h-28 w-28 rounded-full bg-white/12" />
          <span aria-hidden="true" className="absolute -bottom-10 left-6 h-24 w-24 rounded-full bg-black/10" />
          <Icon size={iconSize} className="absolute bottom-3 right-3 opacity-90" />
        </>
      )}
      {coverUrl ? <span aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-black/45 to-transparent" /> : null}
      <div className="relative">{children}</div>
    </div>
  );
}
