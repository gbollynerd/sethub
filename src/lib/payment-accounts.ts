import type { SupabaseClient } from "@supabase/supabase-js";

export type AccountLite = {
  id: string;
  name: string;
  kind: string;
  bank_name: string | null;
  account_name: string | null;
  account_number: string | null;
  is_primary: boolean;
  is_active: boolean;
};

/** "GTBank · 0123456789 · Class of 2008 Alumni" — what a treasurer recognises. */
export function accountLabel(a: Pick<AccountLite, "name" | "kind" | "bank_name" | "account_number" | "account_name">) {
  if (a.kind === "cash") return `${a.name} (cash, in person)`;
  if (a.kind === "gateway") return `${a.name} (online payment link)`;
  return [a.bank_name || a.name, a.account_number, a.account_name].filter(Boolean).join(" · ") || a.name;
}

/** The set's own payment accounts, primary first. Dues are paid into one of these. */
export async function setPayAccounts(supabase: SupabaseClient, setId: string, includeInactive = false) {
  let q = supabase
    .from("finance_accounts")
    .select("id, name, kind, bank_name, account_name, account_number, is_primary, is_active")
    .eq("set_id", setId)
    .is("department_id", null);
  if (!includeInactive) q = q.eq("is_active", true);
  const { data } = await q.order("is_primary", { ascending: false }).order("created_at");
  return ((data ?? []) as AccountLite[]).filter((a) => a.kind === "cash" || Boolean(a.account_number));
}
