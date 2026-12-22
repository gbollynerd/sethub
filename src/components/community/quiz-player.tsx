"use client";

import { CharCount } from "@/components/char-count";
import { LIMITS } from "@/lib/text-limits";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Alert, Spinner } from "@/components/forms";
import { IconCheck, IconChat, IconClock, IconClose, IconTrophy } from "@/components/icons";
import { Confetti } from "@/components/community/quiz-live";
import { clock, ordinal, themeOf } from "@/components/community/quiz-look";

interface PlayAnswer { id: string; label: string; is_correct?: boolean }
interface PlayQuestion {
  id: string;
  prompt: string;
  kind: string; // single | multiple | true_false | text
  points: number;
  image_url: string | null;
  answers: PlayAnswer[];
}
interface Play {
  attempt_id: string | null;
  started_at: string | null;
  server_now: string | null;
  attempts_used: number;
  questions: PlayQuestion[];
}
interface Result {
  score: number;
  max_score: number;
  duration_s: number;
  pass_mark: number | null;
  rank: number | null;
  players: number | null;
}
interface Lock { correct: string[]; ok: boolean | null; chosen: string[] }

const LETTERS = "ABCDEFGH";
const SAVE = (attempt: string) => `sethub-quiz-${attempt}`;
interface Saved { i: number; picked: Record<string, string[]>; texts: Record<string, string>; locks?: Record<string, Lock> }
function loadSaved(attempt: string): Saved | null {
  try {
    const raw = localStorage.getItem(SAVE(attempt));
    return raw ? (JSON.parse(raw) as Saved) : null;
  } catch {
    return null;
  }
}

/** A ring that empties as time runs out: brand, then amber, then red. */
function CountdownRing({ left, total, label }: { left: number; total: number; label: string }) {
  const r = 21;
  const c = 2 * Math.PI * r;
  const frac = total > 0 ? Math.max(0, Math.min(1, left / total)) : 0;
  const colour = frac > 0.5 ? "var(--color-brand)" : frac > 0.2 ? "var(--color-caution)" : "var(--color-critical)";
  return (
    <span
      className={`relative grid h-14 w-14 shrink-0 place-items-center ${frac <= 0.2 && left > 0 ? "ring-urgent" : ""}`}
      role="timer"
      aria-label={`${label}: ${clock(left)} left`}
    >
      <svg width="56" height="56" viewBox="0 0 56 56" className="absolute inset-0 -rotate-90" aria-hidden="true">
        <circle cx="28" cy="28" r={r} fill="none" stroke="var(--color-surface-2)" strokeWidth="5" />
        <circle
          cx="28" cy="28" r={r} fill="none" stroke={colour} strokeWidth="5" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - frac)}
          style={{ transition: "stroke-dashoffset 250ms linear, stroke 300ms" }}
        />
      </svg>
      <span className="tabular relative text-[0.78rem] font-semibold" style={{ color: frac <= 0.2 ? "var(--color-critical-ink)" : undefined }}>
        {left >= 60 ? clock(left) : `${left}s`}
      </span>
    </span>
  );
}

function Chip({ children, tone = "plain" }: { children: React.ReactNode; tone?: "plain" | "warm" }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold ${tone === "warm" ? "bg-[var(--color-caution-soft)] text-[var(--color-caution-ink)]" : "bg-[var(--color-surface-2)]"}`}>
      {children}
    </span>
  );
}

/**
 * Play a quiz: one question per screen with lettered answer tiles, a countdown
 * ring, and (when the host allows it) instant right/wrong feedback. The server
 * runs the clock and grades every answer. Hosts can play a test run (preview)
 * that shows the same screens and saves nothing.
 */
export function QuizPlayer({
  quizId,
  setId,
  membershipId,
  title,
  kind,
  attemptsUsed: initialUsed,
  attemptsAllowed,
  timeLimitS,
  questionTimeS,
  questionCount,
  showAnswers,
  passMark,
  preview = false,
  inProgress = false,
}: {
  quizId: string;
  setId: string;
  membershipId: string;
  title: string;
  kind: string;
  attemptsUsed: number;
  attemptsAllowed: number;
  timeLimitS: number | null;
  questionTimeS: number | null;
  questionCount: number;
  showAnswers: boolean;
  passMark: number | null;
  preview?: boolean;
  /** You started an attempt and haven't handed it in: the clock is still running. */
  inProgress?: boolean;
}) {
  const router = useRouter();
  const theme = themeOf(kind);
  const [play, setPlay] = useState<Play | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<Record<string, string[]>>({});
  const [texts, setTexts] = useState<Record<string, string>>({});
  const [locks, setLocks] = useState<Record<string, Lock>>({});
  const [checking, setChecking] = useState(false);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const [qStartedAt, setQStartedAt] = useState<number>(Date.now());
  const [result, setResult] = useState<Result | null>(null);
  const [review, setReview] = useState<Record<string, string[]> | null>(null);
  const [used, setUsed] = useState(initialUsed);
  const [resumed, setResumed] = useState(false);
  const [shared, setShared] = useState<{ channelId: string } | null>(null);
  const [sharing, setSharing] = useState(false);
  const submitting = useRef(false);
  const topRef = useRef<HTMLDivElement>(null);

  // Instant right/wrong after each question, but only on the last attempt: with
  // one still to play, showing the answers would give it away.
  const attemptsLeftAfterThis = preview ? 0 : attemptsAllowed - (result ? used : used + 1);
  const feedback = showAnswers && attemptsLeftAfterThis <= 0;

  const start = async () => {
    setLoading(true);
    setError(null);
    setShared(null);
    const supabase = createClient();
    let p: Play;
    if (preview) {
      const { data, error: err } = await supabase.rpc("preview_quiz", { p_quiz: quizId });
      setLoading(false);
      if (err) return setError(err.message);
      p = { attempt_id: null, started_at: null, server_now: null, attempts_used: 0, questions: (data as { questions: PlayQuestion[] }).questions };
    } else {
      // The server opens (or resumes) the attempt and owns the clock.
      const { data, error: err } = await supabase.rpc("start_quiz_attempt", { p_quiz: quizId });
      setLoading(false);
      if (err) return setError(err.message);
      p = data as Play & { is_open: boolean };
      setUsed(p.attempts_used);
      if (!(data as { is_open: boolean }).is_open) return setError("This quiz isn't open right now.");
      if (!p.attempt_id || !p.started_at) return setError("You've used all your attempts for this quiz.");
    }
    if (!p.questions.length) return setError("This quiz has no questions yet.");

    let started = Date.now();
    let saved: Saved | null = null;
    if (!preview && p.attempt_id && p.started_at && p.server_now) {
      // Server time → this device's clock, so a wrong phone clock can't add time.
      const offset = Date.parse(p.server_now) - Date.now();
      started = Date.parse(p.started_at) - offset;
      saved = loadSaved(p.attempt_id);
    }
    submitting.current = false;
    setResult(null);
    setReview(null);
    setLocks(saved?.locks ?? {});
    setPlay(p);
    setI(saved ? Math.min(saved.i, p.questions.length - 1) : 0);
    setPicked(saved?.picked ?? {});
    setTexts(saved?.texts ?? {});
    setResumed(!preview && Date.now() - started > 3000);
    setStartedAt(started);
    setQStartedAt(Date.now());
    setNow(Date.now());
    topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  // Keep answers on this device while the attempt runs, so a reload doesn't lose them.
  useEffect(() => {
    if (!play?.attempt_id || result) return;
    try {
      localStorage.setItem(SAVE(play.attempt_id), JSON.stringify({ i, picked, texts, locks }));
    } catch {
      /* storage may be unavailable */
    }
  }, [play, i, picked, texts, locks, result]);

  const submit = useCallback(async () => {
    if (!play || !startedAt || submitting.current) return;
    submitting.current = true;
    setLoading(true);
    const secs = Math.round((Date.now() - startedAt) / 1000);

    if (preview) {
      // Grade locally against the key; nothing is saved.
      let score = 0;
      let max = 0;
      const key: Record<string, string[]> = {};
      for (const q of play.questions) {
        max += q.points;
        const right = q.answers.filter((a) => a.is_correct).map((a) => a.id);
        key[q.id] = right;
        const mine = locks[q.id]?.chosen ?? picked[q.id] ?? [];
        if (right.length && mine.length === right.length && mine.every((m) => right.includes(m))) score += q.points;
      }
      setLoading(false);
      setReview(key);
      setResult({ score, max_score: max, duration_s: timeLimitS ? Math.min(secs, timeLimitS) : secs, pass_mark: passMark, rank: null, players: null });
      return;
    }

    const supabase = createClient();
    const responses = play.questions.map((q) => ({ question_id: q.id, answer_ids: picked[q.id] ?? [], text_answer: texts[q.id] ?? null }));
    const { data, error: err } = await supabase.rpc("submit_quiz_attempt", { p_quiz: quizId, p_responses: responses, p_duration_s: secs });
    setLoading(false);
    if (err) {
      submitting.current = false;
      setError(err.message);
      return;
    }
    const r = data as Result & { show_answers: boolean };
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
  }, [play, startedAt, picked, texts, locks, quizId, router, preview, timeLimitS, passMark]);

  // Clock
  useEffect(() => {
    if (!play || result) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [play, result]);

  const totalLeft = timeLimitS && startedAt ? Math.max(0, timeLimitS - Math.floor((now - startedAt) / 1000)) : null;
  const qLeft = questionTimeS && play ? Math.max(0, questionTimeS - Math.floor((now - qStartedAt) / 1000)) : null;

  const q = play?.questions[i];
  const lock = q ? locks[q.id] : undefined;
  const last = play ? i === play.questions.length - 1 : false;

  const goNext = useCallback(() => {
    if (!play) return;
    if (i < play.questions.length - 1) {
      setI(i + 1);
      setQStartedAt(Date.now());
      topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    } else {
      void submit();
    }
  }, [i, play, submit]);

  /** Lock in this question's answer and show right/wrong straight away. */
  const check = useCallback(async () => {
    if (!play || !q || locks[q.id] || checking) return;
    const chosen = picked[q.id] ?? [];
    if (preview) {
      const right = q.answers.filter((a) => a.is_correct).map((a) => a.id);
      const ok = right.length ? chosen.length === right.length && chosen.every((c) => right.includes(c)) : null;
      setLocks((l) => ({ ...l, [q.id]: { correct: right, ok, chosen } }));
      navigator.vibrate?.(ok ? 12 : [20, 40, 20]);
      return;
    }
    setChecking(true);
    const { data, error: err } = await createClient().rpc("answer_quiz_question", {
      p_quiz: quizId, p_question: q.id, p_answer_ids: chosen, p_text: texts[q.id] ?? null,
    });
    setChecking(false);
    if (err) return setError(err.message);
    const d = data as { is_correct: boolean | null; correct_ids: string[]; chosen: string[] };
    setLocks((l) => ({ ...l, [q.id]: { correct: d.correct_ids ?? [], ok: d.is_correct, chosen: d.chosen ?? chosen } }));
    navigator.vibrate?.(d.is_correct ? 12 : [20, 40, 20]);
  }, [play, q, locks, checking, picked, texts, preview, quizId]);

  // Time's up: hand in (whole quiz), or lock and move on (this question).
  useEffect(() => {
    if (result || !play || !q) return;
    if (totalLeft === 0) {
      void submit();
    } else if (qLeft === 0) {
      if (feedback && !locks[q.id]) {
        void check();
      } else if (!feedback || locks[q.id]) {
        const t = setTimeout(goNext, feedback ? 1200 : 0);
        return () => clearTimeout(t);
      }
    }
  }, [totalLeft, qLeft, result, play, q, feedback, locks, submit, check, goNext]);

  const share = async () => {
    if (!result) return;
    setSharing(true);
    setError(null);
    const supabase = createClient();
    const { data: channel } = await supabase
      .from("channels").select("id").eq("set_id", setId).eq("is_default", true).is("archived_at", null).limit(1).maybeSingle();
    if (!channel) {
      setSharing(false);
      return setError("There's no #general channel to share to.");
    }
    const { data: auth } = await supabase.auth.getUser();
    const url = `${window.location.origin}/s/${setId}/community/quizzes/${quizId}`;
    const place = result.rank && result.players ? ` That's ${ordinal(result.rank)} of ${result.players} so far.` : "";
    const body = `🏆 I scored ${result.score}/${result.max_score} on "${title}" in ${clock(result.duration_s)}.${place} Think you can beat it? ${url}`;
    const { error: err } = await supabase.from("messages").insert({
      channel_id: channel.id, membership_id: membershipId, author_id: auth.user?.id, body, body_plain: body, kind: "text",
    });
    setSharing(false);
    if (err) return setError("Couldn't share to #general. Check that you're in the channel.");
    setShared({ channelId: channel.id as string });
  };

  // ------------------------------------------------------------- results
  if (result && play) {
    const pct = result.max_score > 0 ? Math.round((result.score / result.max_score) * 100) : 0;
    const passed = result.pass_mark != null ? result.score >= result.pass_mark : pct >= 50;
    const left = attemptsAllowed - used;
    return (
      <div ref={topRef} className="card overflow-hidden p-0">
        {passed ? <Confetti /> : null}
        <div className="px-5 pb-6 pt-7 text-center sm:px-8">
          {preview ? <p className="mb-3 inline-block rounded-full bg-[var(--color-caution-soft)] px-3 py-1 text-xs font-semibold text-[var(--color-caution-ink)]">Test play · nothing was saved</p> : null}
          <span className={`mx-auto grid h-16 w-16 place-items-center rounded-full ${passed ? "bg-[var(--color-gold)] text-[var(--color-ink)]" : "bg-[var(--color-surface-2)] text-[var(--color-muted)]"}`}>
            <IconTrophy size={30} />
          </span>
          <p className="mt-4 font-display text-xl font-semibold">{passed ? "Well played." : "Good effort."}</p>
          <p className="tabular mt-1 font-display text-6xl font-semibold leading-none">
            {result.score}<span className="text-3xl text-[var(--color-subtle)]">/{result.max_score}</span>
          </p>
          <p className="mt-2 text-sm text-[var(--color-muted)]">
            {pct}% correct{result.pass_mark != null ? (passed ? " · you passed" : ` · pass mark is ${result.pass_mark}`) : ""}
          </p>

          <div className="mt-5 grid grid-cols-3 gap-2 text-left sm:mx-auto sm:max-w-md">
            <div className="rounded-[var(--radius-md)] bg-[var(--color-surface)] p-3 ring-1 ring-[var(--color-line)]">
              <p className="text-[0.68rem] font-semibold uppercase tracking-wide text-[var(--color-subtle)]">Rank</p>
              <p className="tabular mt-0.5 font-display text-lg font-semibold">{result.rank ? ordinal(result.rank) : "–"}</p>
              <p className="text-[0.7rem] text-[var(--color-muted)]">{result.players ? `of ${result.players}` : preview ? "test play" : ""}</p>
            </div>
            <div className="rounded-[var(--radius-md)] bg-[var(--color-surface)] p-3 ring-1 ring-[var(--color-line)]">
              <p className="text-[0.68rem] font-semibold uppercase tracking-wide text-[var(--color-subtle)]">Time</p>
              <p className="tabular mt-0.5 font-display text-lg font-semibold">{clock(result.duration_s)}</p>
              <p className="text-[0.7rem] text-[var(--color-muted)]">{timeLimitS ? `of ${clock(timeLimitS)}` : "taken"}</p>
            </div>
            <div className="rounded-[var(--radius-md)] bg-[var(--color-surface)] p-3 ring-1 ring-[var(--color-line)]">
              <p className="text-[0.68rem] font-semibold uppercase tracking-wide text-[var(--color-subtle)]">Attempt</p>
              <p className="tabular mt-0.5 font-display text-lg font-semibold">{preview ? "Test" : `${used}`}</p>
              <p className="text-[0.7rem] text-[var(--color-muted)]">{preview ? "" : `of ${attemptsAllowed}`}</p>
            </div>
          </div>

          {result.rank && result.players ? (
            <p className="mt-4 text-sm font-semibold">You&apos;re {ordinal(result.rank)} of {result.players}.</p>
          ) : null}

          {error ? <div className="mx-auto mt-4 max-w-md text-left"><Alert tone="error">{error}</Alert></div> : null}

          <div className="mx-auto mt-5 flex max-w-md flex-col gap-2 sm:flex-row sm:justify-center">
            {preview ? (
              <button type="button" onClick={start} className="btn btn-primary">Play the test again</button>
            ) : left > 0 ? (
              <button type="button" onClick={start} disabled={loading} className="btn btn-primary">
                {loading ? <><Spinner /> Loading…</> : `Try again · ${left} left`}
              </button>
            ) : null}
            {!preview ? (
              shared ? (
                <Link href={`/s/${setId}/chat/${shared.channelId}`} className="btn btn-ghost"><IconCheck size={15} /> Shared · open #general</Link>
              ) : (
                <button type="button" onClick={share} disabled={sharing} className="btn btn-ghost">
                  {sharing ? <Spinner /> : <IconChat size={15} />} Share to #general
                </button>
              )
            ) : null}
          </div>
          {!preview && left > 0 && showAnswers ? (
            <p className="mt-3 text-xs text-[var(--color-subtle)]">You&apos;ll see the answers after your last attempt, so every try is fair.</p>
          ) : null}
          {!preview && left <= 0 ? (
            <p className="mt-3 text-xs text-[var(--color-subtle)]">That was your last attempt. Your best score counts in the standings.</p>
          ) : null}
        </div>

        {review ? (
          <div className="border-t border-[var(--color-line)] p-5 sm:p-6">
            <h3 className="font-display text-base font-semibold">Your answers</h3>
            <ol className="mt-3 space-y-3">
              {play.questions.map((pq, n) => {
                const mine = locks[pq.id]?.chosen ?? picked[pq.id] ?? [];
                const right = review[pq.id] ?? [];
                const ok = right.length > 0 && mine.length === right.length && mine.every((m) => right.includes(m));
                return (
                  <li key={pq.id} className="rounded-[var(--radius-md)] border border-[var(--color-line)] p-3.5">
                    <p className="flex items-start gap-2 text-sm font-semibold">
                      {right.length === 0 ? null : ok ? (
                        <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[var(--color-positive-soft)] text-[var(--color-positive-ink)]"><IconCheck size={12} /></span>
                      ) : (
                        <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[var(--color-critical-soft)] text-[var(--color-critical-ink)]"><IconClose size={12} /></span>
                      )}
                      <span>{n + 1}. {pq.prompt}</span>
                    </p>
                    <ul className="mt-2 space-y-1 pl-7 text-sm">
                      {pq.answers.map((a) => (
                        <li
                          key={a.id}
                          className={right.includes(a.id) ? "font-semibold text-[var(--color-positive-ink)]" : mine.includes(a.id) ? "text-[var(--color-critical-ink)] line-through" : "text-[var(--color-muted)]"}
                        >
                          {a.label}
                        </li>
                      ))}
                      {right.length === 0 ? <li className="text-xs text-[var(--color-subtle)]">Your host marks this one.</li> : null}
                    </ul>
                  </li>
                );
              })}
            </ol>
          </div>
        ) : null}
      </div>
    );
  }

  // ------------------------------------------------------------- intro
  if (!play || !q) {
    const outOfAttempts = !preview && used >= attemptsAllowed;
    return (
      <div ref={topRef} className="card overflow-hidden p-0">
        <div className="px-5 py-7 text-center sm:px-8">
          {preview ? <p className="mb-3 inline-block rounded-full bg-[var(--color-caution-soft)] px-3 py-1 text-xs font-semibold text-[var(--color-caution-ink)]">Test play · nothing is saved</p> : null}
          <span className="mx-auto grid h-16 w-16 place-items-center rounded-full text-white" style={{ background: theme.from }}>
            <theme.Icon size={28} />
          </span>
          <h2 className="t-h3 mt-4">{preview ? "Play as a test" : inProgress ? "Pick up where you left off" : used > 0 ? "Ready for another go?" : "Ready to play?"}</h2>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <Chip>{questionCount} question{questionCount === 1 ? "" : "s"}</Chip>
            {timeLimitS ? <Chip tone="warm"><IconClock size={13} /> {clock(timeLimitS)} to finish</Chip> : null}
            {questionTimeS ? <Chip><IconClock size={13} /> {questionTimeS}s per question</Chip> : null}
            {!preview ? <Chip>{used} of {attemptsAllowed} attempt{attemptsAllowed === 1 ? "" : "s"} used</Chip> : null}
          </div>
          <p className="mx-auto mt-4 max-w-md text-sm text-[var(--color-muted)]">
            {preview
              ? "Play it exactly as members will. Your answers and score aren't saved and don't count."
              : inProgress
                ? "You started this quiz and the clock is still running. Your answers so far are saved."
              : timeLimitS
                ? "The clock starts when you tap Play and keeps running if you leave. When time's up, your answers are handed in."
                : "Take your time. Your score and how long you took both count in the standings."}
            {feedback ? " You'll see if you're right after each question." : showAnswers ? " The answers are shown on your last attempt." : ""}
          </p>
          {error ? <div className="mx-auto mt-4 max-w-md text-left"><Alert tone="error">{error}</Alert></div> : null}
          {outOfAttempts ? (
            <p className="mt-5 text-sm font-semibold">You&apos;ve used all your attempts. See where you placed in the leaderboard below.</p>
          ) : (
            <button type="button" onClick={start} disabled={loading} className="btn btn-primary mt-6 h-12 w-full text-base sm:w-auto sm:px-10">
              {loading ? <><Spinner /> Loading…</> : preview ? "Play as a test" : inProgress ? "Continue" : used > 0 ? "Try again" : "Play"}
            </button>
          )}
        </div>
      </div>
    );
  }

  // ------------------------------------------------------------- question
  const chosen = picked[q.id] ?? [];
  const multi = q.kind === "multiple";
  const isText = q.answers.length === 0;
  const toggle = (id: string) => {
    if (lock) return;
    setPicked((prev) => {
      const cur = prev[q.id] ?? [];
      return { ...prev, [q.id]: multi ? (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]) : [id] };
    });
  };
  const shortAnswers = q.answers.length <= 4 && q.answers.every((a) => a.label.length <= 38);
  const answered = isText ? Boolean(texts[q.id]?.trim()) : chosen.length > 0;

  const primaryLabel = feedback && !lock
    ? (checking ? "Checking…" : "Check answer")
    : last ? (preview ? "See my test score" : "Hand in") : "Next question";
  const onPrimary = feedback && !lock ? check : goNext;

  return (
    <div ref={topRef} className="scroll-mt-24">
      <div className="card overflow-hidden p-0">
        {/* Progress: one segment per question */}
        <div className="flex gap-1 px-4 pt-4 sm:px-6" aria-hidden="true">
          {play.questions.map((pq, n) => {
            const l = locks[pq.id];
            const bg = l ? (l.ok === false ? "var(--color-critical)" : l.ok ? "var(--color-positive)" : "var(--color-brand)") : n < i ? "var(--color-brand)" : n === i ? theme.from : "var(--color-surface-2)";
            return <span key={pq.id} className="h-1.5 flex-1 rounded-full transition-colors" style={{ background: bg, opacity: n === i && !l ? 0.75 : 1 }} />;
          })}
        </div>

        <div className="p-4 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[var(--color-subtle)]">
                {preview ? "Test · " : ""}Question {i + 1} of {play.questions.length} · {q.points} pt{q.points === 1 ? "" : "s"}
              </p>
              {multi ? <p className="mt-0.5 text-xs text-[var(--color-brand-deep)]">Pick all that apply</p> : null}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {qLeft != null && questionTimeS ? <CountdownRing left={qLeft} total={questionTimeS} label="This question" /> : null}
              {totalLeft != null && timeLimitS ? <CountdownRing left={totalLeft} total={timeLimitS} label="Quiz" /> : null}
              {totalLeft == null && qLeft == null && startedAt ? (
                <span className="tabular flex items-center gap-1 rounded-full bg-[var(--color-surface-2)] px-2.5 py-1 text-xs font-semibold">
                  <IconClock size={12} /> {clock(Math.max(0, Math.floor((now - startedAt) / 1000)))}
                </span>
              ) : null}
            </div>
          </div>

          {resumed ? (
            <p className="mt-3 rounded-[var(--radius-sm)] bg-[var(--color-caution-soft)] px-3 py-2 text-xs text-[var(--color-caution-ink)]">
              Welcome back. You&apos;re in the attempt you started, and the clock kept running.
            </p>
          ) : null}

          <h2 className="mt-3 font-display text-[1.3rem] font-semibold leading-snug sm:text-[1.45rem]">{q.prompt}</h2>
          {q.image_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={q.image_url} alt="" className="mt-3 max-h-64 w-full rounded-[var(--radius-md)] object-contain" />
          ) : null}

          {isText ? (
            <>
            <textarea
              className="field mt-4 text-base" rows={3} value={texts[q.id] ?? ""} maxLength={LIMITS.answer} disabled={Boolean(lock)}
              onChange={(e) => setTexts({ ...texts, [q.id]: e.target.value })}
              placeholder="Type your answer"
            />
            <CharCount length={(texts[q.id] ?? "").length} max={LIMITS.answer} />
            </>
          ) : (
            <ul className={`mt-4 grid gap-2.5 ${shortAnswers ? "sm:grid-cols-2" : ""}`}>
              {q.answers.map((a, n) => {
                const on = (lock?.chosen ?? chosen).includes(a.id);
                const right = lock ? lock.correct.includes(a.id) : false;
                const wrong = lock ? on && !right : false;
                const state = lock
                  ? right
                    ? "border-[var(--color-positive)] bg-[var(--color-positive-soft)] text-[var(--color-positive-ink)]"
                    : wrong
                      ? "border-[var(--color-critical)] bg-[var(--color-critical-soft)] text-[var(--color-critical-ink)]"
                      : "border-[var(--color-line)] bg-[var(--color-surface)] opacity-60"
                  : on
                    ? "border-[var(--color-brand)] bg-[var(--color-brand-soft)] text-[var(--color-brand-deep)] shadow-[0_0_0_3px_var(--color-brand-tint)]"
                    : "border-[var(--color-line)] bg-[var(--color-surface)] hover:border-[var(--color-line-strong)]";
                return (
                  <li key={a.id}>
                    <button
                      type="button"
                      onClick={() => toggle(a.id)}
                      aria-pressed={on}
                      disabled={Boolean(lock)}
                      className={`flex min-h-[3.5rem] w-full items-center gap-3 rounded-[var(--radius-md)] border-2 px-3.5 py-3 text-left text-[0.98rem] font-medium transition duration-150 active:scale-[0.97] disabled:cursor-default ${state} ${lock && right ? "answer-right" : ""} ${wrong ? "answer-wrong" : ""}`}
                    >
                      <span
                        className={`grid h-8 w-8 shrink-0 place-items-center text-sm font-semibold ${multi ? "rounded-[0.55rem]" : "rounded-full"} ${
                          lock && right ? "bg-[var(--color-positive)] text-white"
                          : wrong ? "bg-[var(--color-critical)] text-white"
                          : on ? "bg-[var(--color-brand-strong)] text-white"
                          : "bg-[var(--color-surface-2)] text-[var(--color-muted)]"
                        }`}
                      >
                        {lock && right ? <IconCheck size={15} /> : wrong ? <IconClose size={15} /> : LETTERS[n] ?? n + 1}
                      </span>
                      <span className="min-w-0 flex-1 break-words">{a.label}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {lock ? (
            <p
              role="status"
              className={`mt-4 flex items-center gap-2 rounded-[var(--radius-sm)] px-3 py-2.5 text-sm font-semibold ${
                lock.ok === null ? "bg-[var(--color-surface-2)]" : lock.ok ? "bg-[var(--color-positive-soft)] text-[var(--color-positive-ink)]" : "bg-[var(--color-critical-soft)] text-[var(--color-critical-ink)]"
              }`}
            >
              {lock.ok === null ? "Answer saved. Your host marks this one." : lock.ok ? `Correct! +${q.points} pt${q.points === 1 ? "" : "s"}` : lock.chosen.length ? "Not quite. The right answer is in green." : "Time's up. The right answer is in green."}
            </p>
          ) : null}

          {error ? <div className="mt-4"><Alert tone="error">{error}</Alert></div> : null}
        </div>
      </div>

      {/* Actions stay in reach of the thumb on phones. */}
      <div className="sticky bottom-[calc(var(--tabbar-h,4rem)+env(safe-area-inset-bottom)+0.5rem)] z-10 mt-3 flex gap-2 lg:bottom-4">
        {i > 0 && !questionTimeS && !feedback ? (
          <button type="button" onClick={() => setI(i - 1)} className="btn btn-ghost h-12 bg-[var(--color-surface)]">Back</button>
        ) : null}
        <button
          type="button"
          onClick={onPrimary}
          disabled={loading || checking || (feedback && !lock && !answered && !(qLeft === 0))}
          className="btn btn-primary h-12 flex-1 text-base shadow-[0_10px_24px_-12px_rgba(8,152,160,0.7)]"
        >
          {loading ? <><Spinner /> Handing in…</> : primaryLabel}
        </button>
      </div>
      {feedback && !lock && !answered ? (
        <p className="mt-2 text-center text-xs text-[var(--color-subtle)]">Pick an answer to check it.</p>
      ) : null}
    </div>
  );
}
