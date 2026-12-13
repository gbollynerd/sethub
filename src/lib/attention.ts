import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { NavCounts } from "@/lib/nav";

export interface PlatformQueues {
  schools: number;
  verify: number;
  reports: number;
  deletions: number;
}

export interface Attention {
  chat: number;
  polls: number;
  quizzes: number;
  elections: number;
  events: number;
  birthdays: number;
  /** Null unless you're a SetHub (platform) admin. */
  platform: PlatformQueues | null;
}

const EMPTY: Attention = { chat: 0, polls: 0, quizzes: 0, elections: 0, events: 0, birthdays: 0, platform: null };

/** What wants the signed-in member's attention in this set (one call per request). */
export const getAttention = cache(async (setId: string): Promise<Attention> => {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("my_attention", { p_set: setId });
  if (error || !data) return EMPTY;
  return { ...EMPTY, ...(data as Partial<Attention>) };
});

export const platformTotal = (p: PlatformQueues | null) =>
  p ? (p.schools ?? 0) + (p.verify ?? 0) + (p.reports ?? 0) + (p.deletions ?? 0) : 0;

/** Menu badge numbers, shared by the sidebar, the phone tab bar and the section tabs. */
export function navCounts(
  a: Attention,
  extra: { dues: number; pending: number; canApprove: boolean },
): NavCounts {
  const platform = platformTotal(a.platform);
  const approvals = extra.canApprove ? extra.pending : 0;
  return {
    unread: a.chat,
    dues: extra.dues,
    pending: extra.pending,
    polls: a.polls,
    quizzes: a.quizzes,
    community: a.polls + a.quizzes,
    elections: a.elections,
    excos: a.elections,
    events: a.events,
    birthdays: a.birthdays,
    platform,
    settings: platform + approvals,
  };
}
