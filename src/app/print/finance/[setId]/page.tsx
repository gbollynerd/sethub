import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { can, getWorkspace } from "@/lib/workspace";
import { ReportToolbar } from "@/components/finance/report-toolbar";
import {
  cell, fmtDate, fmtMoney, fmtMonth, humanize, listTotals, periodLabel, scopeDef, usedColumns, fileBase,
  type FullReport, type Row,
} from "@/lib/finance-report";

export const metadata = { title: "Financial report" };
export const dynamic = "force-dynamic";

/**
 * The financial report as a document: prints cleanly (A4) and downloads as a
 * PDF. Lives outside the set layout so no sidebar or top bar gets printed.
 *
 *   /print/finance/:setId?scope=ledger&from=2026-01-01&to=2026-12-31&department=…
 */
export default async function FinanceReportDocument({
  params,
  searchParams,
}: {
  params: Promise<{ setId: string }>;
  searchParams: Promise<{ scope?: string; from?: string; to?: string; department?: string }>;
}) {
  const { setId } = await params;
  const sp = await searchParams;
  const ws = await getWorkspace(setId);
  const def = scopeDef(sp.scope);
  const from = def.dated ? sp.from || null : null;
  const to = def.dated ? sp.to || null : null;
  const departmentId = sp.department || null;
  const department = departmentId ? ws.departments.find((d) => d.id === departmentId)?.name ?? null : null;
  const currency = ws.set.currency;
  const back = `/s/${setId}/finances/reports`;

  if (!can(ws, "finance.export")) {
    return (
      <Shell>
        <p className="font-display text-lg font-semibold">You can’t open financial reports</p>
        <p className="mt-2 text-sm text-[var(--color-muted)]">The treasurer, financial secretary and auditor can. Ask them for a copy.</p>
        <Link href={`/s/${setId}/finances`} className="btn btn-ghost btn-sm mt-5">← Back to finances</Link>
      </Shell>
    );
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("finance_export_data", {
    p_set_id: setId,
    p_scope: def.value,
    p_from: from,
    p_to: to,
    p_department_id: departmentId,
  });

  const period = def.dated ? periodLabel(from, to) : "As of today";
  const q = new URLSearchParams({ scope: def.value, format: "csv" });
  if (from) q.set("from", from);
  if (to) q.set("to", to);
  if (departmentId) q.set("department", departmentId);

  const rows = (Array.isArray(data) ? data : []) as Row[];
  const cols = usedColumns(def.columns, rows);
  const report = (def.value === "full_report" ? data ?? {} : {}) as FullReport;
  const m = (v: unknown) => fmtMoney(v, currency);

  return (
    <Shell>
      <ReportToolbar
        back={back}
        csvHref={`/api/sets/${setId}/finance/export?${q.toString()}`}
        data={data ?? null}
        meta={{
          scope: def.value,
          institution: ws.set.institution.name,
          setName: ws.set.name,
          department,
          period,
          currency,
          fileName: fileBase(ws.set.name, def.value, from, to),
        }}
      />

      <article className="report-doc theme-paper rounded-[22px] bg-white p-6 shadow-sm sm:p-10 print:rounded-none print:p-0 print:shadow-none">
        <header className="border-b-2 border-[var(--color-brand)] pb-5">
          <p className="t-eyebrow">{def.label}</p>
          <h1 className="t-h1 mt-1.5">{ws.set.institution.name}</h1>
          <p className="mt-1 text-[var(--color-muted)]">
            {[ws.set.name, department, period].filter(Boolean).join(" · ")}
          </p>
          <p className="mt-0.5 text-sm text-[var(--color-subtle)]" data-generated>
            Prepared from the SetHub ledger
          </p>
        </header>

        {error ? (
          <p className="mt-8 rounded-[var(--radius-md)] bg-[var(--color-critical-soft)] p-4 text-sm text-[var(--color-critical-ink)]">
            This report couldn’t be prepared: {error.message}
          </p>
        ) : def.value === "full_report" ? (
          <>
            <section className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                ["Opening balance", report.summary?.opening_balance],
                ["Income", report.summary?.total_income],
                ["Expenses", report.summary?.total_expense],
                ["Closing balance", report.summary?.closing_balance],
              ].map(([label, value]) => (
                <div key={String(label)} className="rounded-[var(--radius-md)] border border-[var(--color-line)] p-3.5">
                  <p className="text-[0.66rem] font-semibold uppercase tracking-[0.1em] text-[var(--color-subtle)]">{label}</p>
                  <p className="tabular mt-1 font-display text-lg font-semibold">{m(value)}</p>
                </div>
              ))}
            </section>
            {!report.summary?.entries && !report.dues?.length ? (
              <Empty text={`No income or expenses have been recorded${from || to ? " in this period" : " yet"}. Record payments and expenses under Finances and they’ll appear here.`} />
            ) : null}

            <Section title="Monthly cash flow">
              <DocTable
                head={["Month", "Income", "Expenses", "Net"]} right={[1, 2, 3]}
                rows={(report.monthly ?? []).map((x) => [fmtMonth(x.month), m(x.income), m(x.expense), m(Number(x.income) - Number(x.expense))])}
              />
            </Section>
            <Section title="By category">
              <DocTable
                head={["Category", "Type", "Entries", "Total"]} right={[2, 3]}
                rows={(report.by_category ?? []).map((c) => [c.category, humanize(c.direction), String(c.entries), m(c.total)])}
              />
            </Section>
            {report.payments_by_method?.length ? (
              <Section title="Confirmed payments by method">
                <DocTable
                  head={["Method", "Payments", "Total"]} right={[1, 2]}
                  rows={report.payments_by_method.map((p) => [humanize(p.method), String(p.payments), m(p.total)])}
                />
              </Section>
            ) : null}
            <Section title="Dues position" note="As of today">
              <DocTable
                head={["Dues", "Paid / members", "Expected", "Collected", "Outstanding"]} right={[1, 2, 3, 4]}
                rows={(report.dues ?? []).map((d) => [
                  [d.title, d.period_label, d.due_date ? `due ${fmtDate(d.due_date)}` : null].filter(Boolean).join(" · "),
                  `${d.paid_count} / ${d.assigned_count}`, m(d.expected_total), m(d.collected_total), m(d.outstanding),
                ])}
              />
            </Section>
          </>
        ) : (
          <>
            <Section title={`${rows.length} ${rows.length === 1 ? "record" : "records"}`}>
              <DocTable
                head={cols.map((c) => c.label)}
                right={cols.map((c, i) => (c.type === "money" ? i : -1)).filter((i) => i >= 0)}
                rows={rows.map((r) => cols.map((c) => cell(c, r, currency)))}
                empty={`No ${def.label.toLowerCase()} ${def.dated && (from || to) ? "in this period" : "recorded yet"}.`}
              />
            </Section>
            {rows.length ? (
              <Section title="Totals">
                <DocTable head={["", "Amount"]} right={[1]} rows={listTotals(def.value, rows).map((t) => [t.label, m(t.value)])} />
              </Section>
            ) : null}
          </>
        )}

        <footer className="mt-10 border-t border-[var(--color-line)] pt-4 text-xs text-[var(--color-subtle)]">
          Every line traces back to a confirmed payment or an approved expense in SetHub.
        </footer>
      </article>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="print-doc-root min-h-screen bg-[var(--color-canvas)] px-3 py-5 sm:px-6 print:bg-white print:p-0">
      <style>{`
        @page { size: A4; margin: 14mm; }
        @media print {
          body > *:not(.print-doc-root) { display: none !important; }
          body { background: #fff !important; }
          .no-print { display: none !important; }
          .report-doc table { page-break-inside: auto; }
          .report-doc tr { page-break-inside: avoid; }
          .report-doc thead { display: table-header-group; }
        }
      `}</style>
      <div className="mx-auto max-w-[60rem]">{children}</div>
    </div>
  );
}

function Section({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <section className="mt-8 break-inside-avoid-page">
      <h2 className="t-h3 mb-2.5">
        {title}
        {note ? <span className="ml-2 text-xs font-normal text-[var(--color-subtle)]">{note}</span> : null}
      </h2>
      {children}
    </section>
  );
}

function Empty({ text }: { text: string }) {
  return <p className="mt-6 rounded-[var(--radius-md)] bg-[var(--color-surface-2)] p-4 text-sm text-[var(--color-muted)]">{text}</p>;
}

function DocTable({ head, rows, right = [], empty = "Nothing to show for this period." }: { head: string[]; rows: string[][]; right?: number[]; empty?: string }) {
  return (
    <div role="region" aria-label="Table" tabIndex={0} className="overflow-x-auto print:overflow-visible">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-[var(--color-line-strong)] text-left text-xs text-[var(--color-subtle)]">
            {head.map((h, i) => (
              <th key={i} className={`py-2 pr-3 font-semibold ${right.includes(i) ? "text-right" : ""}`}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length ? (
            rows.map((r, i) => (
              <tr key={i} className="border-b border-[var(--color-line)] align-top">
                {r.map((v, j) => (
                  <td key={j} className={`py-2 pr-3 ${right.includes(j) ? "tabular whitespace-nowrap text-right" : ""}`}>{v}</td>
                ))}
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan={head.length} className="py-3 text-sm italic text-[var(--color-subtle)]">{empty}</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
