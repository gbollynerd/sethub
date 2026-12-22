import type { SupabaseClient } from "@supabase/supabase-js";
import type { StandingRow } from "@/components/community/quiz-rows";

/** quiz_standings returns at most this many people. */
export const STANDINGS_LIMIT = 100;

/** Midnight on the 1st of a month, Lagos time. 0 is this month, 1 last month. */
export function startOfMonthLagos(monthsAgo = 0, now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos", year: "numeric", month: "2-digit" }).formatToParts(now);
  const y = Number(parts.find((p) => p.type === "year")!.value);
  const m = Number(parts.find((p) => p.type === "month")!.value);
  const d = new Date(Date.UTC(y, m - 1 - monthsAgo, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-01T00:00:00+01:00`;
}

export interface QuizBoard {
  rows: StandingRow[];
  /** "last" when nobody has played yet this month, so last month's result is shown. */
  period: "this" | "last";
  /** A live quiz the member hasn't played yet. */
  toPlay: { id: string; title: string } | null;
}

/** What the dashboard's quiz card needs. Nothing here may break the dashboard, so failures read as empty. */
export async function getQuizBoard(supabase: SupabaseClient, setId: string): Promise<QuizBoard> {
  const [{ data: standings }, { data: open }, { data: overview }] = await Promise.all([
    supabase.rpc("quiz_standings", { p_set: setId, p_since: startOfMonthLagos() }),
    supabase
      .from("quizzes")
      .select("id, title, opens_at, closes_at")
      .eq("set_id", setId)
      .eq("status", "open")
      .order("created_at", { ascending: false })
      .limit(60),
    supabase.rpc("quiz_overview", { p_set: setId }),
  ]);

  const now = Date.now();
  const played = new Set(
    ((overview ?? []) as Array<{ quiz_id: string; my_attempts: number }>).filter((o) => o.my_attempts > 0).map((o) => o.quiz_id),
  );
  const next = overview
    ? (open ?? []).find(
        (q) =>
          !played.has(q.id) &&
          (!q.opens_at || Date.parse(q.opens_at) <= now) &&
          (!q.closes_at || Date.parse(q.closes_at) > now),
      )
    : undefined;
  const toPlay = next ? { id: next.id as string, title: next.title as string } : null;

  const rows = (standings ?? []) as StandingRow[];
  if (rows.length) return { rows, period: "this", toPlay };

  // Standings restart on the 1st: keep last month's result up until someone plays.
  const { data: last } = await supabase.rpc("quiz_standings", { p_set: setId, p_since: startOfMonthLagos(1) });
  return { rows: (last ?? []) as StandingRow[], period: "last", toPlay };
}
