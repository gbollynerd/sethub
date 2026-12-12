import type { SupabaseClient } from "@supabase/supabase-js";
import { first } from "@/lib/rows";

export type UnpaidDue = {
  id: string;
  duesId: string;
  title: string;
  periodLabel: string | null;
  balance: number;
  dueDate: string | null;
  overdue: boolean;
  /** Recorded by the member but not yet confirmed by an officer. */
  awaiting: number;
};

export type PayAccount = {
  id: string;
  name: string;
  kind: string;
  bank_name: string | null;
  account_name: string | null;
  account_number: string | null;
  currency: string;
  is_primary: boolean;
};

/**
 * What the signed-in member still owes in a set, and where to pay it. Used by
 * the dashboard (banner + "You owe" card) and the Dues & payments page.
 */
export async function getMyDues(supabase: SupabaseClient, setId: string, membershipId: string) {
  const [{ data: rows }, { data: accounts }, { data: submitted }] = await Promise.all([
    supabase
      .from("dues_assignments")
      .select("id, balance, status, due_date, dues ( id, title, period_label )")
      .eq("membership_id", membershipId)
      .in("status", ["pending", "partial"])
      .gt("balance", 0)
      .order("due_date", { ascending: true, nullsFirst: false }),
    supabase
      .from("finance_accounts")
      .select("id, name, kind, bank_name, account_name, account_number, currency, is_primary")
      .eq("set_id", setId)
      .is("department_id", null)
      .eq("is_active", true)
      .order("is_primary", { ascending: false })
      .order("created_at"),
    supabase
      .from("payments")
      .select("assignment_id, amount")
      .eq("membership_id", membershipId)
      .eq("status", "submitted"),
  ]);

  // Payments the member has recorded that an officer hasn't confirmed yet.
  const awaitingBy = new Map<string, number>();
  let awaitingTotal = 0;
  for (const p of submitted ?? []) {
    const amt = Number(p.amount);
    awaitingTotal += amt;
    if (p.assignment_id) awaitingBy.set(p.assignment_id as string, (awaitingBy.get(p.assignment_id as string) ?? 0) + amt);
  }

  const today = new Date().toISOString().slice(0, 10);
  const unpaid: UnpaidDue[] = (rows ?? []).map((r) => {
    const due = first(r.dues) as { id: string; title: string; period_label: string | null } | null;
    const dueDate = (r.due_date as string | null) ?? null;
    return {
      id: r.id as string,
      duesId: due?.id ?? "",
      title: due?.title ?? "Dues",
      periodLabel: due?.period_label ?? null,
      balance: Number(r.balance),
      dueDate,
      overdue: Boolean(dueDate && dueDate < today),
      awaiting: awaitingBy.get(r.id as string) ?? 0,
    };
  });

  const outstanding = unpaid.reduce((s, u) => s + u.balance, 0);
  return {
    unpaid,
    outstanding,
    /** Recorded but unconfirmed, across all dues. */
    awaitingTotal,
    /** True when everything owed has been recorded and is just waiting for an officer. */
    allRecorded: outstanding > 0 && unpaid.every((u) => u.awaiting >= u.balance),
    overdueCount: unpaid.filter((u) => u.overdue).length,
    // Accounts with something to pay into (cash needs no details).
    accounts: ((accounts ?? []) as PayAccount[]).filter((a) => a.kind === "cash" || Boolean(a.account_number)),
  };
}
