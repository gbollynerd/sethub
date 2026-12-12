"use client";

import { confirmDialog } from "@/lib/confirm-dialog";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Alert, Spinner } from "@/components/forms";
import { Badge } from "@/components/ui";

export type PaymentAccount = {
  id: string;
  name: string;
  kind: string;
  bank_name: string | null;
  account_name: string | null;
  account_number: string | null;
  currency: string;
  is_primary: boolean;
  is_active: boolean;
};

const KINDS = [
  ["bank", "Bank account"],
  ["wallet", "Mobile money / wallet"],
  ["gateway", "Online payment link"],
  ["project", "Project account"],
  ["cash", "Cash (paid in person)"],
] as const;

const CURRENCIES = ["NGN", "USD", "GBP", "EUR", "CAD", "GHS", "KES", "ZAR"];

const blank = (currency: string): PaymentAccount => ({
  id: "",
  name: "",
  kind: "bank",
  bank_name: "",
  account_name: "",
  account_number: "",
  currency,
  is_primary: false,
  is_active: true,
});

/**
 * Where members send money. Members see active accounts on Dues & payments,
 * primary first. Only the owner and finance officers can change them
 * (enforced by the database too).
 */
export function PaymentAccountsManager({
  setId,
  accounts,
  currency,
}: {
  setId: string;
  accounts: PaymentAccount[];
  currency: string;
}) {
  const [adding, setAdding] = useState(accounts.length === 0);
  const active = accounts.filter((a) => a.is_active);
  const inactive = accounts.filter((a) => !a.is_active);

  return (
    <div className="space-y-4">
      {active.map((a) => (
        <AccountCard key={a.id} setId={setId} account={a} onlyActive={active.length === 1} />
      ))}
      {adding ? (
        <AccountCard setId={setId} account={blank(currency)} isNew onlyActive={active.length === 0} onDone={() => setAdding(false)} />
      ) : (
        <button type="button" className="btn btn-ghost w-full" onClick={() => setAdding(true)}>
          + Add another account
        </button>
      )}
      {inactive.length ? (
        <details className="card p-4">
          <summary className="cursor-pointer text-sm font-semibold">Hidden from members ({inactive.length})</summary>
          <div className="mt-3 space-y-3">
            {inactive.map((a) => (
              <AccountCard key={a.id} setId={setId} account={a} onlyActive={false} />
            ))}
          </div>
        </details>
      ) : null}
    </div>
  );
}

function AccountCard({
  setId,
  account,
  isNew = false,
  onlyActive,
  onDone,
}: {
  setId: string;
  account: PaymentAccount;
  isNew?: boolean;
  onlyActive: boolean;
  onDone?: () => void;
}) {
  const router = useRouter();
  const [a, setA] = useState(account);
  const [editing, setEditing] = useState(isNew || (!account.account_number && account.is_active && account.kind !== "cash"));
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  const field = (k: keyof PaymentAccount) => `acct-${account.id || "new"}-${k}`;
  const set = (patch: Partial<PaymentAccount>) => setA((cur) => ({ ...cur, ...patch }));
  const needsNumber = a.kind !== "cash";

  const run = (fn: () => Promise<string | null>, after?: () => void) =>
    start(async () => {
      setError(null);
      setSaved(false);
      const err = await fn();
      if (err) return setError(err);
      after?.();
      router.refresh();
    });

  // Only one primary per set: clear the others before marking this one.
  const makePrimary = async (supabase: ReturnType<typeof createClient>, id: string) => {
    const { error: e1 } = await supabase.from("finance_accounts").update({ is_primary: false }).eq("set_id", setId).is("department_id", null).neq("id", id);
    if (e1) return e1.message;
    const { error: e2 } = await supabase.from("finance_accounts").update({ is_primary: true }).eq("id", id);
    return e2 ? e2.message : null;
  };

  const save = () => {
    const name = a.name.trim();
    if (!name) return setError("Give the account a name members will recognise, e.g. “Main account”.");
    if (needsNumber && !(a.account_number ?? "").trim()) {
      return setError(a.kind === "gateway" ? "Add the payment link." : "Add the account number.");
    }
    if (a.kind === "gateway" && !/^https:\/\//i.test((a.account_number ?? "").trim())) {
      return setError("Payment links must start with https://");
    }
    run(async () => {
      const supabase = createClient();
      const row = {
        name,
        kind: a.kind,
        bank_name: (a.bank_name ?? "").trim() || null,
        account_name: (a.account_name ?? "").trim() || null,
        account_number: needsNumber ? (a.account_number ?? "").trim() : null,
        currency: a.currency,
      };
      if (isNew) {
        const { data, error } = await supabase
          .from("finance_accounts")
          .insert({ ...row, set_id: setId, is_active: true, is_primary: false })
          .select("id")
          .single();
        if (error || !data) return friendly(error?.message);
        if (onlyActive || a.is_primary) {
          const e = await makePrimary(supabase, data.id as string);
          if (e) return friendly(e);
        }
        return null;
      }
      const { error } = await supabase.from("finance_accounts").update(row).eq("id", a.id).select("id").single();
      return error ? friendly(error.message) : null;
    }, () => {
      if (isNew) onDone?.();
      else {
        setEditing(false);
        setSaved(true);
      }
    });
  };

  const setActive = async (on: boolean) => {
    if (!on && !(await confirmDialog(`Hide “${a.name}” from members? They'll stop seeing it on Dues & payments. You can show it again later.`))) return;
    run(async () => {
      const supabase = createClient();
      const { error } = await supabase
        .from("finance_accounts")
        .update({ is_active: on, ...(on ? {} : { is_primary: false }) })
        .eq("id", a.id)
        .select("id")
        .single();
      return error ? friendly(error.message) : null;
    });
  };

  const primary = () => run(async () => {
    const e = await makePrimary(createClient(), a.id);
    return e ? friendly(e) : null;
  });

  return (
    <div className="card p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-display font-semibold">{isNew ? "New account" : a.name}</p>
        <div className="flex flex-wrap gap-1.5">
          {!isNew && account.is_primary && account.is_active && !onlyActive ? <Badge tone="brand">Primary</Badge> : null}
          {!isNew && !account.is_active ? <Badge tone="default">Hidden</Badge> : null}
          {!isNew && account.is_active && needsNumber && !account.account_number ? <Badge tone="caution">Details missing</Badge> : null}
        </div>
      </div>

      {editing ? (
        <div className="mt-4 space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="field-label" htmlFor={field("name")}>Name members see</label>
              <input id={field("name")} className="field" maxLength={80} value={a.name} placeholder="Main account"
                onChange={(e) => set({ name: e.target.value })} />
            </div>
            <div>
              <label className="field-label" htmlFor={field("kind")}>Type</label>
              <select id={field("kind")} className="field" value={a.kind} onChange={(e) => set({ kind: e.target.value })}>
                {KINDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </div>
          </div>
          {needsNumber ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="field-label" htmlFor={field("bank_name")}>{a.kind === "gateway" ? "Provider" : a.kind === "wallet" ? "Provider" : "Bank"}</label>
                <input id={field("bank_name")} className="field" maxLength={80} value={a.bank_name ?? ""}
                  placeholder={a.kind === "gateway" ? "Paystack, Flutterwave…" : a.kind === "wallet" ? "OPay, Palmpay, M-Pesa…" : "GTBank"}
                  onChange={(e) => set({ bank_name: e.target.value })} />
              </div>
              <div>
                <label className="field-label" htmlFor={field("account_name")}>Account name</label>
                <input id={field("account_name")} className="field" maxLength={120} value={a.account_name ?? ""}
                  placeholder="The name on the account"
                  onChange={(e) => set({ account_name: e.target.value })} />
              </div>
              <div>
                <label className="field-label" htmlFor={field("account_number")}>{a.kind === "gateway" ? "Payment link" : "Account number"}</label>
                <input id={field("account_number")} className="field tabular" maxLength={a.kind === "gateway" ? 300 : 40}
                  inputMode={a.kind === "gateway" ? "url" : "numeric"} autoComplete="off"
                  value={a.account_number ?? ""} placeholder={a.kind === "gateway" ? "https://paystack.com/pay/…" : "0123456789"}
                  onChange={(e) => set({ account_number: e.target.value })} />
              </div>
              <div>
                <label className="field-label" htmlFor={field("currency")}>Currency</label>
                <select id={field("currency")} className="field" value={a.currency} onChange={(e) => set({ currency: e.target.value })}>
                  {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
            </div>
          ) : (
            <p className="text-sm text-[var(--color-muted)]">Members pay in person; the financial secretary records it.</p>
          )}
          {isNew && !onlyActive ? (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="accent-[var(--color-brand)]" checked={a.is_primary} onChange={(e) => set({ is_primary: e.target.checked })} />
              Make this the primary account (shown first)
            </label>
          ) : null}
          {error ? <Alert tone="error">{error}</Alert> : null}
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-primary btn-sm" disabled={pending} onClick={save}>
              {pending ? <Spinner /> : null} {isNew ? "Add account" : "Save"}
            </button>
            <button type="button" className="btn btn-quiet btn-sm" disabled={pending}
              onClick={() => { setA(account); setError(null); if (isNew) onDone?.(); else setEditing(false); }}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-2 space-y-3">
          <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[9rem_1fr]">
            {needsNumber ? (
              <>
                <dt className="text-[var(--color-muted)]">{a.kind === "gateway" || a.kind === "wallet" ? "Provider" : "Bank"}</dt><dd>{a.bank_name || "—"}</dd>
                <dt className="text-[var(--color-muted)]">Account name</dt><dd>{a.account_name || "—"}</dd>
                <dt className="text-[var(--color-muted)]">{a.kind === "gateway" ? "Payment link" : "Account number"}</dt>
                <dd className="tabular break-all font-mono tracking-wide">{a.account_number || "—"}</dd>
              </>
            ) : (
              <><dt className="text-[var(--color-muted)]">Type</dt><dd>Cash, paid in person</dd></>
            )}
            <dt className="text-[var(--color-muted)]">Currency</dt><dd>{a.currency}</dd>
          </dl>
          {saved ? <Alert tone="success">Saved. Members see the update on Dues & payments.</Alert> : null}
          {error ? <Alert tone="error">{error}</Alert> : null}
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-ghost btn-sm" disabled={pending} onClick={() => setEditing(true)}>Edit</button>
            {account.is_active && !account.is_primary && !onlyActive ? (
              <button type="button" className="btn btn-quiet btn-sm" disabled={pending} onClick={primary}>Make primary</button>
            ) : null}
            {account.is_active ? (
              <button type="button" className="btn btn-quiet btn-sm" disabled={pending} onClick={() => setActive(false)}>Hide from members</button>
            ) : (
              <button type="button" className="btn btn-quiet btn-sm" disabled={pending} onClick={() => setActive(true)}>Show to members</button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function friendly(message?: string) {
  if (!message) return "That didn't save. Please try again.";
  if (/row-level|permission|0 rows|multiple \(or no\) rows/i.test(message)) {
    return "You don't have permission to change payment accounts. Ask the set owner or treasurer.";
  }
  return "That didn't save. Please try again.";
}
