import Link from "next/link";
import { accountLabel, type AccountLite } from "@/lib/payment-accounts";

/**
 * "Where members pay" on the dues forms. A due or levy can go to a different
 * account from the others (a building levy into the project account, say), so
 * each due names its own. Accounts are added on the Payment accounts page.
 */
export function PayToAccountField({
  setId,
  accounts,
  defaultValue,
  canManageAccounts,
  back,
}: {
  setId: string;
  accounts: AccountLite[];
  defaultValue?: string | null;
  canManageAccounts: boolean;
  /** Where Payment accounts should send the user back to. */
  back: string;
}) {
  const addHref = `/s/${setId}/finances/accounts?back=${encodeURIComponent(back)}`;
  const chosen = defaultValue && accounts.some((a) => a.id === defaultValue) ? defaultValue : accounts.find((a) => a.is_active)?.id ?? "";

  return (
    <div id="pay-to" className="scroll-mt-24">
      <label className="field-label" htmlFor="account_id">
        Where members pay <span className="ml-0.5 text-[var(--color-critical-ink)]">*</span>
      </label>
      <select id="account_id" name="account_id" className="field" required defaultValue={chosen} aria-describedby="account_id-hint">
        {accounts.map((a) => (
          <option key={a.id} value={a.id} disabled={!a.is_active && a.id !== defaultValue}>
            {accountLabel(a)}{a.is_primary ? " (primary)" : ""}{a.is_active ? "" : " — switched off"}
          </option>
        ))}
      </select>
      <p id="account_id-hint" className="mt-1.5 text-xs text-[var(--color-muted)]">
        Members see this account on their dues and pay this due into it.{" "}
        {canManageAccounts ? (
          <>
            Not listed?{" "}
            <Link href={addHref} className="font-semibold text-[var(--color-brand-deep)] underline-offset-2 hover:underline">
              Add it in Payment accounts
            </Link>{" "}
            first.
          </>
        ) : (
          "Not listed? Ask the treasurer to add it in Payment accounts."
        )}
      </p>
    </div>
  );
}

/** Shown in place of the dues form when the set has no account to pay into yet. */
export function NoPayAccount({ setId, canManageAccounts, back }: { setId: string; canManageAccounts: boolean; back: string }) {
  return (
    <div className="rounded-[var(--radius-md)] border border-[var(--color-caution)]/50 bg-[var(--color-caution-soft)] p-5">
      <p className="font-display font-semibold">Add a payment account first</p>
      <p className="mt-1.5 text-sm leading-relaxed text-[var(--color-ink-2)]">
        Every due needs an account for members to pay into: the bank, account number and account name they&apos;ll
        transfer to. {canManageAccounts ? "Add it, then come back here." : "Ask the treasurer or the set owner to add one in Payment accounts."}
      </p>
      {canManageAccounts ? (
        <Link href={`/s/${setId}/finances/accounts?back=${encodeURIComponent(back)}`} className="btn btn-primary btn-sm mt-4">
          Add a payment account
        </Link>
      ) : null}
    </div>
  );
}
