"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Alert, Spinner } from "@/components/forms";
import { IconCheck, IconClock, IconClose, IconTrophy } from "@/components/icons";

interface PlayQuestion {
  id: string;
  prompt: string;
  kind: string; // single | multiple | true_false | text
  points: number;
  image_url: string | null;
  answers: Array<{ id: string; label: string }>;
}

interface Play {
  is_open: boolean;
  attempt_id: string | null;
  started_at: string | null;
  server_now: string;
  attempts_used: number;
  attempts_allowed: number;
  time_limit_s: number | null;
  question_time_s: number | null;
  questions: PlayQuestion[];
}

interface Result {
  duration_s?: number;
  score: number;
  max_score: number;
  show_answers: boolean;
  pass_mark: number | null;
}

function clock(s: number) {
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, "0")}`;
}

const SAVE = (attempt: string) => `sethub-quiz-${attempt}`;
interface Saved { i: number; picked: Record<string, string[]>; texts: Record<string, string> }
function loadSaved(attempt: string): Saved | null {
  try {
    const raw = localStorage.getItem(SAVE(attempt));
    return raw ? (JSON.parse(raw) as Saved) : null;
  } catch {
    return null;
  }
}

/**
 * Take a quiz: one question per screen, optional per-question and overall
 * timers, graded on the server by submit_quiz_attempt (members never see the
 * answer key until they've submitted, and only if the quiz shows answers).
 */
export function QuizPlayer({
  quizId,
  title,
  attemptsUsed: initialUsed,
  attemptsAllowed,
  timeLimitS,
  questionTimeS,
  questionCount,
}: {
  quizId: string;
  title: string;
  attemptsUsed: number;
  attemptsAllowed: number;
  timeLimitS: number | null;
  questionTimeS: number | null;
  questionCount: number;
}) {
  const router = useRouter();
  const [play, setPlay] = useState<Play | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<Record<string, string[]>>({});
  const [texts, setTexts] = useState<Record<string, string>>({});
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const [qStartedAt, setQStartedAt] = useState<number>(Date.now());
  const [result, setResult] = useState<Result | null>(null);
  const [review, setReview] = useState<Record<string, string[]> | null>(null);
  const submitting = useRef(false);
  const [used, setUsed] = useState(initialUsed);
  const [resumed, setResumed] = useState(false);

  const start = async () => {
    setLoading(true);
    setError(null);
    const supabase = createClient();
    // The server opens (or resumes) the attempt and owns the clock.
    const { data, error: err } = await supabase.rpc("start_quiz_attempt", { p_quiz: quizId });
    setLoading(false);
    if (err) {
      setError(err.message);
      return;
    }
    const p = data as Play;
    if (!p.is_open) {
      setError("This quiz isn't open right now.");
      return;
    }
    setUsed(p.attempts_used);
    if (p.attempts_used >= p.attempts_allowed || !p.attempt_id || !p.started_at) {
      setError("You've used all your attempts for this quiz.");
      return;
    }
    if (!p.questions.length) {
      setError("This quiz has no questions yet.");
      return;
    }
    // Server time → this device's clock, so a wrong phone clock can't add time.
    const offset = Date.parse(p.server_now) - Date.now();
    const started = Date.parse(p.started_at) - offset;
    const saved = loadSaved(p.attempt_id);
    const isResume = Date.now() - started > 3000;
    submitting.current = false;
    setResult(null);
    setReview(null);
    setPlay(p);
    setI(saved ? Math.min(saved.i, p.questions.length - 1) : 0);
    setPicked(saved?.picked ?? {});
    setTexts(saved?.texts ?? {});
    setResumed(isResume);
    setStartedAt(started);
    setQStartedAt(Date.now());
    setNow(Date.now());
  };

  // Keep answers on this device while the attempt runs, so a reload doesn't lose them.
  useEffect(() => {
    if (!play?.attempt_id || result) return;
    try {
      localStorage.setItem(SAVE(play.attempt_id), JSON.stringify({ i, picked, texts }));
    } catch {
      /* storage may be unavailable */
    }
  }, [play, i, picked, texts, result]);

  const submit = useCallback(async () => {
    if (!play || !startedAt || submitting.current) return;
    submitting.current = true;
    setLoading(true);
    const supabase = createClient();
    const responses = play.questions.map((q) => ({
      question_id: q.id,
      answer_ids: picked[q.id] ?? [],
      text_answer: texts[q.id] ?? null,
    }));
    const { data, error: err } = await supabase.rpc("submit_quiz_attempt", {
      p_quiz: quizId,
      p_responses: responses,
      p_duration_s: Math.round((Date.now() - startedAt) / 1000),
    });
    setLoading(false);
    if (err) {
      submitting.current = false;
      setError(err.message);
      return;
    }
    const r = data as Result;
    try {
      if (play.attempt_id) localStorage.removeItem(SAVE(play.attempt_id));
    } catch {
      /* ignore */
    }
    setUsed((u) => u + 1);
    setResult(r);
    if (r.show_answers) {
      const { data: key } = await supabase
        .from("quiz_answers")
        .select("id, question_id, is_correct")
        .in("question_id", play.questions.map((q) => q.id))
        .eq("is_correct", true);
      const map: Record<string, string[]> = {};
      for (const k of key ?? []) map[k.question_id as string] = [...(map[k.question_id as string] ?? []), k.id as string];
      setReview(map);
    }
    router.refresh();
  }, [play, startedAt, picked, texts, quizId, router]);

  // Timers
  useEffect(() => {
    if (!play || result) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [play, result]);

  const totalLeft = play?.time_limit_s && startedAt ? Math.max(0, play.time_limit_s - Math.floor((now - startedAt) / 1000)) : null;
  const qLeft = play?.question_time_s ? Math.max(0, play.question_time_s - Math.floor((now - qStartedAt) / 1000)) : null;

  const next = useCallback(() => {
    if (!play) return;
    if (i < play.questions.length - 1) {
      setI(i + 1);
      setQStartedAt(Date.now());
    } else {
      void submit();
    }
  }, [i, play, submit]);

  useEffect(() => {
    if (result || !play) return;
    if (totalLeft === 0) void submit();
    else if (qLeft === 0) next();
  }, [totalLeft, qLeft, result, play, submit, next]);

  // ---------------------------------------------------------------- views
  if (result && play) {
    const pct = result.max_score > 0 ? Math.round((result.score / result.max_score) * 100) : 0;
    const passed = result.pass_mark == null || result.score >= result.pass_mark;
    return (
      <div className="card p-6 text-center">
        <span className={`mx-auto grid h-16 w-16 place-items-center rounded-full ${passed ? "bg-[var(--color-positive-soft)] text-[var(--color-positive-ink)]" : "bg-[var(--color-caution-soft)] text-[var(--color-caution-ink)]"}`}>
          <IconTrophy size={30} />
        </span>
        <p className="t-eyebrow mt-4">Your score</p>
        <p className="tabular mt-1 font-display text-5xl font-semibold">
          {result.score}<span className="text-2xl text-[var(--color-subtle)]">/{result.max_score}</span>
        </p>
        <p className="mt-2 text-sm text-[var(--color-muted)]">
          {pct}%{result.pass_mark != null ? (passed ? " — you passed!" : ` — pass mark is ${result.pass_mark}`) : ""}
        </p>
        <div className="mt-4 flex flex-wrap justify-center gap-2 text-xs">
          {result.duration_s != null ? (
            <span className="flex items-center gap-1 rounded-full bg-[var(--color-surface-2)] px-3 py-1.5 font-semibold">
              <IconClock size={13} /> Time taken {clock(result.duration_s)}
            </span>
          ) : null}
          <span className="rounded-full bg-[var(--color-surface-2)] px-3 py-1.5 font-semibold">
            Attempt {used} of {attemptsAllowed}
          </span>
        </div>
        {used < attemptsAllowed ? (
          <button type="button" onClick={start} disabled={loading} className="btn btn-primary mt-5 w-full sm:w-auto">
            {loading ? <><Spinner /> Loading…</> : `Try again · ${attemptsAllowed - used} attempt${attemptsAllowed - used === 1 ? "" : "s"} left`}
          </button>
        ) : (
          <p className="mt-4 text-xs text-[var(--color-subtle)]">That was your last attempt. Your best score counts on the leaderboard.</p>
        )}

        {review ? (
          <ol className="mt-6 space-y-3 text-left">
            {play.questions.map((q, n) => {
              const mine = picked[q.id] ?? [];
              const right = review[q.id] ?? [];
              const ok = right.length > 0 && mine.length === right.length && mine.every((m) => right.includes(m));
              return (
                <li key={q.id} className="rounded-[var(--radius-md)] border border-[var(--color-line)] p-3.5">
                  <p className="flex items-start gap-2 text-sm font-semibold">
                    {right.length === 0 ? null : ok ? (
                      <IconCheck size={16} className="mt-0.5 shrink-0 text-[var(--color-positive-ink)]" />
                    ) : (
                      <IconClose size={16} className="mt-0.5 shrink-0 text-[var(--color-critical-ink)]" />
                    )}
                    {n + 1}. {q.prompt}
                  </p>
                  <ul className="mt-2 space-y-1 pl-6 text-sm">
                    {q.answers.map((a) => (
                      <li
                        key={a.id}
                        className={
                          right.includes(a.id)
                            ? "font-medium text-[var(--color-positive-ink)]"
                            : mine.includes(a.id)
                              ? "text-[var(--color-critical-ink)] line-through"
                              : "text-[var(--color-muted)]"
                        }
                      >
                        {a.label}
                      </li>
                    ))}
                    {right.length === 0 ? <li className="text-xs text-[var(--color-subtle)]">Graded by the quiz host.</li> : null}
                  </ul>
                </li>
              );
            })}
          </ol>
        ) : null}
      </div>
    );
  }

  if (!play) {
    return (
      <div className="card p-6 text-center">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-[var(--color-brand-soft)] text-[var(--color-brand-dark)]">
          <IconTrophy size={26} />
        </span>
        <h2 className="t-h3 mt-3">Ready for {title}?</h2>
        <div className="mt-3 flex flex-wrap justify-center gap-2 text-xs">
          <span className="rounded-full bg-[var(--color-surface-2)] px-3 py-1.5 font-semibold">{questionCount} question{questionCount === 1 ? "" : "s"}</span>
          {timeLimitS ? (
            <span className="flex items-center gap-1 rounded-full bg-[var(--color-caution-soft)] px-3 py-1.5 font-semibold text-[var(--color-caution-ink)]">
              <IconClock size={13} /> {clock(timeLimitS)} to finish
            </span>
          ) : null}
          {questionTimeS ? (
            <span className="flex items-center gap-1 rounded-full bg-[var(--color-surface-2)] px-3 py-1.5 font-semibold">
              <IconClock size={13} /> {questionTimeS}s per question
            </span>
          ) : null}
          <span className="rounded-full bg-[var(--color-surface-2)] px-3 py-1.5 font-semibold">
            {used} of {attemptsAllowed} attempt{attemptsAllowed === 1 ? "" : "s"} used
          </span>
        </div>
        <p className="mt-3 text-sm text-[var(--color-muted)]">
          {timeLimitS
            ? "The clock starts when you tap Start and keeps running if you leave. When time is up, your answers are handed in."
            : "Your answers are handed in at the end. Your time counts on the leaderboard."}
        </p>
        {error ? <div className="mt-4"><Alert tone="error">{error}</Alert></div> : null}
        {used < attemptsAllowed ? (
          <button type="button" onClick={start} disabled={loading} className="btn btn-primary mt-5 w-full sm:w-auto">
            {loading ? <><Spinner /> Loading…</> : used > 0 ? "Try again" : "Start quiz"}
          </button>
        ) : (
          <p className="mt-4 text-sm font-semibold">You&apos;ve used all your attempts. See where you placed on the leaderboard.</p>
        )}
      </div>
    );
  }

  const q = play.questions[i];
  const chosen = picked[q.id] ?? [];
  const multi = q.kind === "multiple";
  const isText = q.answers.length === 0;
  const toggle = (id: string) =>
    setPicked((prev) => {
      const cur = prev[q.id] ?? [];
      return { ...prev, [q.id]: multi ? (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]) : [id] };
    });

  return (
    <div className="card overflow-hidden p-0">
      <div className="h-1.5 bg-[var(--color-surface-2)]">
        <div className="h-full bg-[var(--color-brand)] transition-all" style={{ width: `${((i + 1) / play.questions.length) * 100}%` }} />
      </div>
      <div className="p-5 sm:p-6">
        <div className="flex items-center justify-between gap-2 text-xs text-[var(--color-subtle)]">
          <span>Question {i + 1} of {play.questions.length} · {q.points} pt{q.points === 1 ? "" : "s"}</span>
          <span className="flex items-center gap-3">
            {qLeft != null ? <span className={`flex items-center gap-1 tabular font-semibold ${qLeft <= 5 ? "text-[var(--color-critical-ink)]" : ""}`}><IconClock size={13} /> {qLeft}s</span> : null}
            {totalLeft == null && startedAt ? <span className="flex items-center gap-1 tabular"><IconClock size={13} /> {clock(Math.max(0, Math.floor((now - startedAt) / 1000)))}</span> : null}
            {totalLeft != null ? <span className={`flex items-center gap-1 tabular font-semibold ${totalLeft <= 30 ? "text-[var(--color-critical-ink)]" : ""}`}><IconClock size={13} /> {clock(totalLeft)}</span> : null}
          </span>
        </div>

        {resumed ? (
          <p className="mt-2 rounded-[var(--radius-sm)] bg-[var(--color-caution-soft)] px-3 py-2 text-xs text-[var(--color-caution-ink)]">
            You&apos;re back in the attempt you started. The clock kept running.
          </p>
        ) : null}
        <h2 className="mt-3 font-display text-[1.2rem] font-semibold leading-snug">{q.prompt}</h2>
        {q.image_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={q.image_url} alt="" className="mt-3 max-h-60 w-full rounded-[var(--radius-md)] object-contain" />
        ) : null}
        {multi ? <p className="mt-1 text-xs text-[var(--color-subtle)]">Pick all that apply.</p> : null}

        {isText ? (
          <textarea
            className="field mt-4" rows={3} value={texts[q.id] ?? ""}
            onChange={(e) => setTexts({ ...texts, [q.id]: e.target.value })}
            placeholder="Type your answer…"
          />
        ) : (
          <ul className="mt-4 space-y-2">
            {q.answers.map((a) => {
              const on = chosen.includes(a.id);
              return (
                <li key={a.id}>
                  <button
                    type="button"
                    onClick={() => toggle(a.id)}
                    aria-pressed={on}
                    className={`flex w-full items-center gap-3 rounded-[var(--radius-md)] border px-4 py-3.5 text-left text-[0.95rem] transition active:scale-[0.99] ${
                      on
                        ? "border-[var(--color-brand)] bg-[var(--color-brand-soft)] font-semibold text-[var(--color-brand-deep)]"
                        : "border-[var(--color-line)] bg-[var(--color-surface)] hover:border-[var(--color-line-strong)]"
                    }`}
                  >
                    <span className={`grid h-5 w-5 shrink-0 place-items-center border-2 ${multi ? "rounded-md" : "rounded-full"} ${on ? "border-[var(--color-brand)] bg-[var(--color-brand-strong)] text-white" : "border-[var(--color-line-strong)]"}`}>
                      {on ? <IconCheck size={12} /> : null}
                    </span>
                    {a.label}
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {error ? <div className="mt-4"><Alert tone="error">{error}</Alert></div> : null}

        <div className="mt-5 flex gap-2">
          {i > 0 && !play.question_time_s ? (
            <button type="button" onClick={() => setI(i - 1)} className="btn btn-ghost">Back</button>
          ) : null}
          <button type="button" onClick={next} disabled={loading} className="btn btn-primary flex-1">
            {loading ? <><Spinner /> Submitting…</> : i < play.questions.length - 1 ? "Next" : "Submit answers"}
          </button>
        </div>
      </div>
    </div>
  );
}
