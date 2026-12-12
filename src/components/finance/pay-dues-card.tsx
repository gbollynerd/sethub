import Link from "next/link";
import type { ReactNode } from "react";
import { CopyText } from "@/components/finance/copy-text";
import { Badge } from "@/components/ui";
import { IconChevron, IconWallet } from "@/components/icons";
import { formatDate, money } from "@/lib/format";
import type { PayAccount, PayGroup, UnpaidDue } from "@/lib/my-dues";

/**
 * "Your dues" card: the balance, each unpaid due (past-due first), where to pay,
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

  const remaining = Math.max(outstanding - awaitingTotal, 0);
  const status = allRecorded
    ? { label: "Waiting for confirmation", cls: "bg-[var(--color-brand-soft)] text-[var(--color-brand-deep)]" }
    : overdue
      ? { label: overdue === 1 ? "1 past its due date" : `${overdue} past their due date`, cls: "bg-[var(--color-caution-soft)] text-[var(--color-caution-ink)]" }
      : { label: `${unpaid.length} ${unpaid.length === 1 ? "due" : "dues"} to settle`, cls: "bg-[var(--color-surface-2)] text-[var(--color-muted)]" };

  return (
    <section
      id="pay"
      aria-labelledby="pay-dues-title"
      className="card scroll-mt-24 overflow-hidden p-0"
    >
      <div className="grid lg:grid-cols-[1.15fr_1fr]">
        {/* Your dues */}
        <div className="relative p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-2 font-display text-sm font-semibold text-[var(--color-ink-2)]">
              <span className="grid h-8 w-8 place-items-center rounded-full bg-[var(--color-brand-soft)] text-[var(--color-brand-deep)]">
                <IconWallet size={16} />
              </span>
              Your dues
            </p>
            <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${status.cls}`}>{status.label}</span>
          </div>

          <div className="mt-4">
            <h2 id="pay-dues-title" className="tabular font-display text-[2rem] font-semibold leading-none tracking-tight text-[var(--color-ink)] sm:text-[2.25rem]">
              {money(allRecorded ? awaitingTotal : outstanding, currency)}
            </h2>
            <p className="mt-1.5 text-sm text-[var(--color-muted)]">
              {allRecorded
                ? "recorded by you, waiting for the treasurer to confirm"
                : awaitingTotal > 0
                  ? `balance to pay · ${money(awaitingTotal, currency)} already recorded, ${money(remaining, currency)} still to send`
                  : "balance to pay"}
            </p>
          </div>

          {allRecorded ? (
            <p className="mt-3 rounded-[var(--radius-md)] bg-[var(--color-brand-soft)] px-3.5 py-2.5 text-sm leading-relaxed text-[var(--color-brand-deep)]">
              Thank you. The treasurer will check it against the bank statement and your balance updates once it&apos;s
              confirmed. You&apos;ll get a notification either way.
            </p>
          ) : null}

          <ul className="mt-4 divide-y divide-[var(--color-line)] rounded-[var(--radius-md)] border border-[var(--color-line)]">
            {shown.map((u) => (
              <li key={u.id} className="flex items-start justify-between gap-3 px-3.5 py-3 text-sm">
                <span className="min-w-0">
                  <span className="block truncate font-medium text-[var(--color-ink)]">
                    {u.title}
                    {u.periodLabel ? <span className="font-normal text-[var(--color-muted)]"> · {u.periodLabel}</span> : null}
                  </span>
                  <span className="mt-0.5 block text-xs text-[var(--color-muted)]">
                    {u.awaiting >= u.balance ? (
                      <span className="font-medium text-[var(--color-brand-deep)]">Recorded · waiting for confirmation</span>
                    ) : u.overdue ? (
                      <span className="font-medium text-[var(--color-caution-ink)]">Was due {formatDate(u.dueDate!)}</span>
                    ) : u.dueDate ? (
                      `Due ${formatDate(u.dueDate)}`
                    ) : (
                      "No due date"
                    )}
                    {u.awaiting > 0 && u.awaiting < u.balance ? ` · ${money(u.awaiting, currency)} recorded` : ""}
                    {split && u.accountId && accountName.get(u.accountId) ? ` · pay to ${accountName.get(u.accountId)}` : ""}
                  </span>
                </span>
                <span className="tabular shrink-0 font-semibold text-[var(--color-ink)]">{money(u.balance, currency)}</span>
              </li>
            ))}
            {sorted.length > shown.length ? (
              <li className="px-3.5 py-2.5 text-xs text-[var(--color-muted)]">
                and {sorted.length - shown.length} more {sorted.length - shown.length === 1 ? "due" : "dues"}
              </li>
            ) : null}
          </ul>

          <div className="mt-5 flex flex-wrap gap-2">
            {/* Same-page jumps use a plain link so the browser's hash change fires
                and ScrollToHash can bring the form into view and focus it. */}
            {recordHref.startsWith("#") ? (
              <a href={recordHref} className={`btn btn-sm ${allRecorded ? "btn-ghost" : "btn-primary"}`}>
                {allRecorded ? "Record another payment" : "I've made a payment"}
              </a>
            ) : (
              <Link href={recordHref} className={`btn btn-sm ${allRecorded ? "btn-ghost" : "btn-primary"}`}>
                {allRecorded ? "Record another payment" : "I've made a payment"}
              </Link>
            )}
            {showDetailsLink ? (
              <Link href={`/s/${setId}/finances/my-dues`} className="btn btn-ghost btn-sm">See all dues</Link>
            ) : null}
          </div>
        </div>

        {/* Where to pay */}
        <div className="border-t border-[var(--color-line)] bg-[var(--color-canvas-2)] p-5 sm:p-6 lg:border-l lg:border-t-0">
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
                  <li key={g.account.id} className="rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-surface)] p-3.5">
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
            <div className="mt-3 rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-surface)] p-3.5">
              {accountDetails(groups[0].account)}
              {unpaid.length > 1 ? <p className="mt-2 text-xs text-[var(--color-muted)]">All your dues go to this account.</p> : null}
            </div>
          ) : accounts.length ? (
            <ul className="mt-3 space-y-3">
              {accounts.map((a) => (
                <li key={a.id} className="rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-surface)] p-3.5">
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
          <details className="group mt-4 text-xs leading-relaxed text-[var(--color-muted)]">
            <summary className="flex min-h-10 cursor-pointer list-none items-center gap-1.5 font-semibold text-[var(--color-ink-2)] [&::-webkit-details-marker]:hidden">
              <IconChevron size={13} className="transition group-open:rotate-90" /> How paying works
            </summary>
            <ol className="mt-1 space-y-1.5 pl-5">
              <li><strong className="text-[var(--color-ink-2)]">Transfer</strong> {split ? "each amount to its account" : "to the account above"} from your bank app.</li>
              <li><strong className="text-[var(--color-ink-2)]">Record it here</strong> with the bank reference. This doesn&apos;t move money; it tells the treasurer to look for it.</li>
              <li><strong className="text-[var(--color-ink-2)]">The treasurer confirms</strong> it against the bank statement. Then your balance goes down and the payment joins the set&apos;s records. If it can&apos;t be matched, you&apos;re told why.</li>
            </ol>
          </details>
        </div>
      </div>
    </section>
  );
}
