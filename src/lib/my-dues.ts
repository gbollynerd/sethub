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
  /** The account this due is paid into (null if the set has none yet). */
  accountId: string | null;
};

/** One account and the dues a member should send to it. */
export type PayGroup = { account: PayAccount; dues: UnpaidDue[]; total: number };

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
      .select("id, balance, status, due_date, dues ( id, title, period_label, account_id )")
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

  // Accounts with something to pay into (cash needs no details).
  const payAccounts = ((accounts ?? []) as PayAccount[]).filter((a) => a.kind === "cash" || Boolean(a.account_number));
  const fallback = payAccounts[0]?.id ?? null;
  const known = new Set(payAccounts.map((a) => a.id));

  const today = new Date().toISOString().slice(0, 10);
  const unpaid: UnpaidDue[] = (rows ?? []).map((r) => {
    const due = first(r.dues) as { id: string; title: string; period_label: string | null; account_id: string | null } | null;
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
      // A due without an account (or whose account was switched off) falls back to the primary one.
      accountId: due?.account_id && known.has(due.account_id) ? due.account_id : fallback,
    };
  });

  // Where to send what: one group per account, in the set's account order.
  const groups: PayGroup[] = payAccounts
    .map((account) => {
      const dues = unpaid.filter((u) => u.accountId === account.id);
      return { account, dues, total: dues.reduce((n, u) => n + u.balance, 0) };
    })
    .filter((g) => g.dues.length);

  const outstanding = unpaid.reduce((s, u) => s + u.balance, 0);
  return {
    unpaid,
    outstanding,
    /** Recorded but unconfirmed, across all dues. */
    awaitingTotal,
    /** True when everything owed has been recorded and is just waiting for an officer. */
    allRecorded: outstanding > 0 && unpaid.every((u) => u.awaiting >= u.balance),
    overdueCount: unpaid.filter((u) => u.overdue).length,
    accounts: payAccounts,
    /** The accounts this member actually needs to pay into, each with its dues. */
    groups,
  };
}
