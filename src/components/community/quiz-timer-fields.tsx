import { Select } from "@/components/forms";

const TOTAL = [0, 60, 120, 180, 300, 600, 900, 1200, 1800, 2700, 3600];
const PER_Q = [0, 10, 15, 20, 30, 45, 60, 90, 120];

function label(secs: number) {
  if (!secs) return "No time limit";
  if (secs < 60) return `${secs} seconds`;
  const m = secs / 60;
  return m === 60 ? "1 hour" : `${Number.isInteger(m) ? m : m.toFixed(1)} minute${m === 1 ? "" : "s"}`;
}

/** Pick a whole-quiz timer and an optional per-question timer, in plain minutes/seconds. */
export function QuizTimerFields({ total, perQuestion }: { total?: number | null; perQuestion?: number | null }) {
  // Keep a value set earlier that isn't one of the presets.
  const totals = total && !TOTAL.includes(total) ? [...TOTAL, total].sort((a, b) => a - b) : TOTAL;
  const perQs = perQuestion && !PER_Q.includes(perQuestion) ? [...PER_Q, perQuestion].sort((a, b) => a - b) : PER_Q;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Select
        label="Time to finish the quiz"
        name="time_limit_s"
        options={totals.map((s) => ({ value: String(s), label: label(s) }))}
        defaultValue={String(total ?? 0)}
        hint="Answers are handed in automatically when time runs out."
      />
      <Select
        label="Time per question"
        name="question_time_s"
        options={perQs.map((s) => ({ value: String(s), label: s ? `${s} seconds` : "No limit" }))}
        defaultValue={String(perQuestion ?? 0)}
        hint="Moves on by itself when a question's time is up."
      />
    </div>
  );
}
