import Link from "next/link";
import type { ReactNode } from "react";
import { CopyText } from "@/components/finance/copy-text";
import { Badge } from "@/components/ui";
import { formatDate, money } from "@/lib/format";
import type { PayAccount, PayGroup, UnpaidDue } from "@/lib/my-dues";

/**
 * "You owe" card: the total, each unpaid due (overdue first), where to pay,
 * and the button to record a transfer. Same card on the dashboard and the
 * Dues & payments page, so members learn one way to pay.
 *
 * It goes away once every due is paid: an officer has confirmed payments
 * covering the balance, or waived it. A payment the member has only recorded
 * doesn't clear it; until it's confirmed the card says it's waiting.
 */
export function PayDuesCard({
  setId,
  currency,
  outstanding,
  awaitingTotal = 0,
  allRecorded = false,
  unpaid,
  accounts,
  groups = [],
  canManageAccounts,
  recordHref,
  showDetailsLink = false,
}: {
  setId: string;
  currency: string;
  outstanding: number;
  /** Recorded by the member, not yet confirmed. */
  awaitingTotal?: number;
  /** Everything owed has been recorded and is waiting for an officer. */
  allRecorded?: boolean;
  unpaid: UnpaidDue[];
  accounts: PayAccount[];
  /** Each account the member needs to pay into, with its dues. */
  groups?: PayGroup[];
  canManageAccounts: boolean;
  /** Where "I've paid — record it" goes. */
  recordHref: string;
  showDetailsLink?: boolean;
}) {
  const overdue = unpaid.filter((u) => u.overdue).length;
  const sorted = [...unpaid].sort((a, b) => Number(b.overdue) - Number(a.overdue));
  const shown = sorted.slice(0, 4);
  const split = groups.length > 1;
  const accountName = new Map(groups.map((g) => [g.account.id, g.account.name]));

  /** Bank details for one account, with a copy button. */
  const accountDetails = (a: PayAccount, badge?: ReactNode) => (
    <>
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold">{a.name}</p>
        {badge}
      </div>
      {a.kind === "cash" ? (
        <p className="mt-1 text-sm text-[var(--color-muted)]">Pay in person to the financial secretary.</p>
      ) : a.kind === "gateway" ? (
        <>
          {a.bank_name ? <p className="mt-0.5 text-sm text-[var(--color-muted)]">{a.bank_name}</p> : null}
          <a href={a.account_number!} target="_blank" rel="noopener noreferrer" className="btn btn-soft btn-sm mt-2">Pay online</a>
        </>
      ) : (
        <>
          <p className="mt-0.5 text-sm text-[var(--color-muted)]">{[a.bank_name, a.account_name].filter(Boolean).join(" · ")}</p>
          <div className="mt-1 flex items-center justify-between gap-2">
            <p className="tabular font-mono text-base font-semibold tracking-wider">
              {a.account_number}
              {a.currency && a.currency !== currency ? (
                <span className="ml-2 font-sans text-xs font-normal text-[var(--color-muted)]">{a.currency}</span>
              ) : null}
            </p>
            <CopyText text={a.account_number!} label={`${a.name} account number`} />
          </div>
        </>
      )}
    </>
  );

  return (
    <section
      id="pay"
      aria-labelledby="pay-dues-title"
      className="card scroll-mt-24 overflow-hidden border-[var(--color-caution)]/40 p-0"
    >
      <div className="grid gap-0 lg:grid-cols-[1.1fr_1fr]">
        {/* What you owe */}
        <div className={`${allRecorded ? "bg-[var(--color-brand-soft)]" : "bg-[var(--color-caution-soft)]"} p-5 sm:p-6`}>
          <p className={`t-eyebrow keep ${allRecorded ? "text-[var(--color-brand-deep)]" : "text-[var(--color-caution-ink)]"}`}>
            {allRecorded ? "Waiting for confirmation" : overdue ? `${overdue} overdue` : "Dues outstanding"}
          </p>
          <h2 id="pay-dues-title" className="mt-1 font-display text-[1.65rem] font-semibold leading-tight text-[var(--color-ink)]">
            {allRecorded ? `${money(awaitingTotal, currency)} recorded` : `You owe ${money(outstanding, currency)}`}
          </h2>
          {allRecorded ? (
            <p className="mt-1.5 text-sm leading-relaxed text-[var(--color-ink-2)]">
              Thanks! The treasurer will check it against the bank statement. Your balance updates once it&apos;s
              confirmed, and you&apos;ll be notified either way.
            </p>
          ) : awaitingTotal > 0 ? (
            <p className="mt-1.5 text-sm text-[var(--color-ink-2)]">
              {money(awaitingTotal, currency)} you recorded is awaiting confirmation.
            </p>
          ) : null}
          <ul className="mt-4 space-y-2">
            {shown.map((u) => (
              <li key={u.id} className="flex items-start justify-between gap-3 text-sm">
                <span className="min-w-0">
                  <span className="font-medium">{u.title}</span>
                  {u.periodLabel ? <span className="text-[var(--color-muted)]"> · {u.periodLabel}</span> : null}
                  <span className="block text-xs text-[var(--color-muted)]">
                    {u.awaiting >= u.balance ? (
                      <span className="font-semibold text-[var(--color-brand-deep)]">Recorded · awaiting confirmation</span>
                    ) : u.overdue ? (
                      <span className="font-semibold text-[var(--color-critical-ink)]">Overdue since {formatDate(u.dueDate!)}</span>
                    ) : u.dueDate ? (
                      `Due ${formatDate(u.dueDate)}`
                    ) : (
                      "No due date"
                    )}
                    {u.awaiting > 0 && u.awaiting < u.balance ? ` · ${money(u.awaiting, currency)} awaiting confirmation` : ""}
                    {split && u.accountId && accountName.get(u.accountId) ? (
                      <span className="block">Pay to {accountName.get(u.accountId)}</span>
                    ) : null}
                  </span>
                </span>
                <span className="tabular shrink-0 font-semibold">{money(u.balance, currency)}</span>
              </li>
            ))}
          </ul>
          {sorted.length > shown.length ? (
            <p className="mt-2 text-xs text-[var(--color-muted)]">+ {sorted.length - shown.length} more</p>
          ) : null}
          <div className="mt-5 flex flex-wrap gap-2">
            <Link href={recordHref} className={`btn btn-sm ${allRecorded ? "btn-ghost" : "btn-primary"}`}>
              {allRecorded ? "Record another payment" : "I've paid — record it"}
            </Link>
            {showDetailsLink ? (
              <Link href={`/s/${setId}/finances/my-dues`} className="btn btn-ghost btn-sm">See all dues</Link>
            ) : null}
          </div>
        </div>

        {/* Where to pay */}
        <div className="p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-sm font-semibold">Where to pay</h3>
            {canManageAccounts ? (
              <Link href={`/s/${setId}/finances/accounts`} className="-my-2 inline-flex min-h-10 items-center py-2 text-xs font-semibold text-[var(--color-brand-deep)] underline-offset-2 hover:underline">
                Manage accounts
              </Link>
            ) : null}
          </div>
          {split ? (
            <>
              <p className="mt-1 text-xs text-[var(--color-muted)]">
                Your dues go to {groups.length} different accounts. Send each amount to its own account.
              </p>
              <ul className="mt-3 space-y-3">
                {groups.map((g) => (
                  <li key={g.account.id} className="rounded-[var(--radius-md)] border border-[var(--color-line)] p-3.5">
                    {(() => {
                      // What's left to send once recorded-but-unconfirmed payments are counted.
                      const toSend = g.dues.reduce((n, u) => n + Math.max(u.balance - u.awaiting, 0), 0);
                      return accountDetails(
                        g.account,
                        toSend > 0
                          ? <span className="tabular shrink-0 text-sm font-semibold">Send {money(toSend, currency)}</span>
                          : <Badge tone="brand">Recorded</Badge>,
                      );
                    })()}
                    <ul className="mt-2.5 space-y-1 border-t border-[var(--color-line)] pt-2.5 text-xs text-[var(--color-muted)]">
                      {g.dues.map((u) => (
                        <li key={u.id} className="flex justify-between gap-3">
                          <span className="min-w-0 truncate">For {u.title}{u.periodLabel ? ` · ${u.periodLabel}` : ""}</span>
                          <span className="tabular shrink-0">{money(u.balance, currency)}</span>
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
            </>
          ) : groups.length === 1 ? (
            <div className="mt-3 rounded-[var(--radius-md)] border border-[var(--color-line)] p-3.5">
              {accountDetails(groups[0].account)}
              {unpaid.length > 1 ? <p className="mt-2 text-xs text-[var(--color-muted)]">All your dues go to this account.</p> : null}
            </div>
          ) : accounts.length ? (
            <ul className="mt-3 space-y-3">
              {accounts.map((a) => (
                <li key={a.id} className="rounded-[var(--radius-md)] border border-[var(--color-line)] p-3.5">
                  {accountDetails(a, a.is_primary && accounts.length > 1 ? <Badge tone="brand">Primary</Badge> : undefined)}
                </li>
              ))}
            </ul>
          ) : canManageAccounts ? (
            <p className="mt-3 text-sm text-[var(--color-muted)]">
              Members can&apos;t see where to pay yet.{" "}
              <Link href={`/s/${setId}/finances/accounts`} className="font-semibold text-[var(--color-brand-deep)] underline-offset-2 hover:underline">
                Add the account details
              </Link>
            </p>
          ) : (
            <p className="mt-3 text-sm text-[var(--color-muted)]">
              The treasurer hasn&apos;t added the account details yet. Ask in your set&apos;s chat.
            </p>
          )}
          <ol className="mt-4 space-y-1.5 text-xs leading-relaxed text-[var(--color-muted)]">
            <li><strong className="text-[var(--color-ink-2)]">1. Transfer</strong> {split ? "each amount to its account" : "to the account above"} from your bank app.</li>
            <li><strong className="text-[var(--color-ink-2)]">2. Record it here</strong> with the bank reference. This doesn&apos;t move money; it tells the treasurer to look for it.</li>
            <li><strong className="text-[var(--color-ink-2)]">3. The treasurer confirms</strong> it against the bank statement. Only then does your balance go down and the payment join the set ledger. If it&apos;s rejected, you&apos;re told why.</li>
          </ol>
        </div>
      </div>
    </section>
  );
}
