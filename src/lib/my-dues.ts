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
  const [{ data: rows }, { data: accounts }] = await Promise.all([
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
  ]);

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
    };
  });

  return {
    unpaid,
    outstanding: unpaid.reduce((s, u) => s + u.balance, 0),
    overdueCount: unpaid.filter((u) => u.overdue).length,
    // Accounts with something to pay into (cash needs no details).
    accounts: ((accounts ?? []) as PayAccount[]).filter((a) => a.kind === "cash" || Boolean(a.account_number)),
  };
}
