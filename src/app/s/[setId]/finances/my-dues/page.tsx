import { redirect } from "next/navigation";
import Link from "next/link";
import { DUES_STATUS, PAYMENT_STATUS } from "@/lib/payment-status";
import { createClient } from "@/lib/supabase/server";
import { can, getWorkspace } from "@/lib/workspace";
import { PayDuesCard } from "@/components/finance/pay-dues-card";
import { getMyDues } from "@/lib/my-dues";
import { accountLabel } from "@/lib/payment-accounts";
import { Badge, Card, EmptyState, PageHeader, Progress, SectionHeader, StatTile, Table, Td, Tr } from "@/components/ui";
import { RecordPayment } from "@/components/finance/record-payment";
import { ScrollToHash } from "@/components/scroll-to-hash";
import { first } from "@/lib/rows";
import { formatDate, money, titleCase } from "@/lib/format";

export const metadata = { title: "Dues & payments" };
export const dynamic = "force-dynamic";

export default async function MyDuesPage({ params }: { params: Promise<{ setId: string }> }) {
  const { setId } = await params;
  const ws = await getWorkspace(setId);
  if (ws.visiting) redirect(`/s/${setId}/finances`);
  const supabase = await createClient();
  const currency = ws.set.currency;

  const [{ data: assignments }, { data: payments }, myDues] = await Promise.all([
    supabase
      .from("dues_assignments")
      .select("id, amount_due, amount_paid, balance, status, due_date, dues ( id, title, period_label, frequency, currency, department_id )")
      .eq("membership_id", ws.membershipId)
      .order("due_date", { ascending: false }),
    supabase
      .from("payments")
      .select("id, amount, currency, method, status, paid_at, reference, note, rejected_reason, dues ( title )")
      .eq("membership_id", ws.membershipId)
      .order("paid_at", { ascending: false })
      .limit(20),
    getMyDues(supabase, setId, ws.membershipId),
  ]);

  const canManageAccounts = ws.isOwner || can(ws, "finance.statements");

  const rows = (assignments ?? []).map((a) => ({
    id: a.id as string,
    due: first(a.dues) as { id: string; title: string; period_label: string | null; frequency: string; currency: string } | null,
    amountDue: Number(a.amount_due),
    amountPaid: Number(a.amount_paid),
    balance: Number(a.balance),
    status: a.status as string,
    dueDate: a.due_date as string | null,
  }));

  const outstanding = rows.reduce((s, r) => s + Math.max(r.balance, 0), 0);
  const paidTotal = rows.reduce((s, r) => s + r.amountPaid, 0);
  const expected = rows.reduce((s, r) => s + r.amountDue, 0);
  const unpaid = rows.filter((r) => r.balance > 0);
  // Paid above what was due: a voluntary contribution, not credit towards other dues.
  const extraOnDues = rows.reduce((s, r) => s + Math.max(-r.balance, 0), 0);

  return (
    <div className="mx-auto max-w-[76rem]">
      <PageHeader
        eyebrow={`Just for you · ${ws.set.name}`}
        title="Dues & payments"
        description="Your dues for this set, where to pay, and what you've already paid. Only you can see this page."
      />

      {unpaid.length ? (
        <div className="mb-7">
          <PayDuesCard
            setId={setId}
            currency={currency}
            outstanding={outstanding}
            awaitingTotal={myDues.awaitingTotal}
            allRecorded={myDues.allRecorded}
            unpaid={myDues.unpaid}
            accounts={myDues.accounts}
            groups={myDues.groups}
            canManageAccounts={canManageAccounts}
            recordHref="#record"
          />
        </div>
      ) : null}

      {/* The balance to pay is already the headline of the card above. */}
      <div className="stat-grid grid grid-cols-2 gap-3 sm:gap-4">
        <StatTile label="Paid to date" value={money(paidTotal, currency)} icon="check" tone="positive" sub={extraOnDues > 0 ? `Includes ${money(extraOnDues, currency)} extra contribution` : undefined} />
        <StatTile label="Assigned in total" value={money(expected, currency)} icon="wallet" tone="brand" />
      </div>

      {expected > 0 ? (
        <div className="mt-5">
          <Progress
            value={((paidTotal - extraOnDues) / expected) * 100}
            tone={outstanding > 0 ? "caution" : "positive"}
            label="Your payment record"
          />
        </div>
      ) : null}

      <div className="mt-7 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-6">
          <section>
            <SectionHeader title="Your dues" />
            {rows.length === 0 ? (
              <EmptyState icon="wallet" title="Nothing assigned to you yet" description="When the set creates dues you will see them here." />
            ) : (
              <Table headers={["Dues", "Due", "Amount", "Paid", "Balance", "Status"]}>
                {rows.map((r) => (
                  <Tr key={r.id}>
                    <Td className="font-medium">
                      {r.due?.title ?? "Dues"}
                      {r.due?.period_label ? (
                        <span className="block text-xs text-[var(--color-subtle)]">{r.due.period_label}</span>
                      ) : null}
                    </Td>
                    <Td className="whitespace-nowrap text-[var(--color-muted)]">
                      {r.dueDate ? formatDate(r.dueDate) : "—"}
                    </Td>
                    <Td className="tabular">{money(r.amountDue, currency)}</Td>
                    <Td className="tabular text-[var(--color-positive-ink)]">
                      {money(r.amountPaid, currency)}
                      {r.balance < 0 ? <span className="block text-xs">{money(-r.balance, currency)} extra, thank you</span> : null}
                    </Td>
                    <Td className={`tabular font-semibold ${r.balance > 0 ? "text-[var(--color-critical-ink)]" : ""}`}>
                      {money(Math.max(r.balance, 0), currency)}
                    </Td>
                    <Td>
                      <Badge tone={(DUES_STATUS[r.status] ?? DUES_STATUS.pending).tone}>
                        {(DUES_STATUS[r.status] ?? { label: titleCase(r.status) }).label}
                      </Badge>
                    </Td>
                  </Tr>
                ))}
              </Table>
            )}
          </section>

          <section>
            <SectionHeader title="Your payment history" hint="“Awaiting confirmation” means the treasurer hasn’t checked it yet" />
            {payments?.length ? (
              <Table headers={["Date", "For", "Amount", "Method", "Status"]} dense>
                {payments.map((p) => {
                  const due = first(p.dues) as { title: string } | null;
                  return (
                    <Tr key={p.id}>
                      <Td className="whitespace-nowrap text-[var(--color-muted)]">{formatDate(p.paid_at)}</Td>
                      <Td className="max-w-[12rem] truncate">{due?.title ?? p.note ?? "Payment"}</Td>
                      <Td className="tabular font-semibold">{money(p.amount, p.currency)}</Td>
                      <Td className="text-[var(--color-muted)]">{titleCase(p.method)}</Td>
                      <Td>
                        <Badge tone={(PAYMENT_STATUS[p.status] ?? PAYMENT_STATUS.submitted).tone}>
                          {(PAYMENT_STATUS[p.status] ?? { label: titleCase(p.status) }).label}
                        </Badge>
                        {p.status === "failed" && p.rejected_reason ? (
                          <span className="mt-1 block max-w-[14rem] text-xs text-[var(--color-critical-ink)]">{p.rejected_reason}</span>
                        ) : null}
                      </Td>
                    </Tr>
                  );
                })}
              </Table>
            ) : (
              <EmptyState icon="finance" title="No payments recorded" description="Your payments will appear here." />
            )}
          </section>
        </div>

        {/* On phones the record form comes first: it's what this page is for. */}
        <div className="order-first min-w-0 space-y-6 lg:order-none">
          {unpaid.length || myDues.accounts.length ? (
            <div id="record" className="scroll-mt-24">
            <ScrollToHash id="record" />
            <Card>
              <SectionHeader title="Record a payment" hint="After you transfer, record it here and an officer will confirm it. You can give more than your dues." />
              <RecordPayment
                setId={setId}
                membershipId={ws.membershipId}
                currency={currency}
                extraAccountId={myDues.accounts[0]?.id ?? null}
                assignments={unpaid.map((u) => {
                  const accountId = myDues.unpaid.find((x) => x.id === u.id)?.accountId ?? null;
                  const account = myDues.accounts.find((a) => a.id === accountId);
                  return {
                    id: u.id,
                    duesId: u.due?.id ?? "",
                    label: `${u.due?.title ?? "Dues"}${u.due?.period_label ? ` · ${u.due.period_label}` : ""}`,
                    balance: u.balance,
                    accountId,
                    accountLabel: account ? accountLabel(account) : null,
                  };
                })}
              />
            </Card>
            </div>
          ) : null}


          <Card>
            <p className="font-display text-sm font-semibold">How payments are confirmed</p>
            <ol className="mt-3 space-y-2.5 text-sm leading-relaxed text-[var(--color-muted)]">
              <li>1. You transfer the money and record it here with the reference.</li>
              <li>2. The financial secretary matches it against the bank statement.</li>
              <li>3. Once confirmed, it is added to the set ledger, which every member can see.</li>
            </ol>
            <Link href={`/s/${setId}/finances`} className="btn btn-ghost btn-sm mt-4 w-full">
              View the set ledger
            </Link>
          </Card>
        </div>
      </div>
    </div>
  );
}
