"use client";

import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import {
  cell, fmtDate, fmtMoney, fmtMonth, humanize, listTotals, scopeDef, usedColumns,
  type FullReport, type ReportScope, type Row,
} from "@/lib/finance-report";

const TEAL: [number, number, number] = [8, 152, 160];
const INK: [number, number, number] = [27, 27, 47];
const MUTED: [number, number, number] = [110, 110, 125];
const LINE: [number, number, number] = [226, 223, 212];

export interface PdfMeta {
  scope: ReportScope;
  institution: string;
  setName: string;
  department: string | null;
  period: string;
  currency: string;
  generatedAt: string;
  fileName: string;
}

/** Builds the report as a real PDF file and downloads it. */
export function downloadReportPdf(meta: PdfMeta, data: unknown) {
  buildReportPdf(meta, data).save(`${meta.fileName}.pdf`);
}

/** The PDF document itself (separate so it can be tested outside the browser). */
export function buildReportPdf(meta: PdfMeta, data: unknown) {
  const def = scopeDef(meta.scope);
  const rows = (Array.isArray(data) ? data : []) as Row[];
  const cols = meta.scope === "full_report" ? [] : usedColumns(def.columns, rows);
  const doc = new jsPDF({ unit: "pt", format: "a4", orientation: cols.length > 6 ? "landscape" : "portrait" });
  const W = doc.internal.pageSize.getWidth();
  const M = 40;
  const money = (v: unknown) => fmtMoney(v, meta.currency, false);

  // Header
  doc.setFillColor(...TEAL);
  doc.rect(0, 0, W, 6, "F");
  doc.setTextColor(...TEAL);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.text(def.label.toUpperCase(), M, 42, { charSpace: 0.8 });
  doc.setTextColor(...INK);
  doc.setFontSize(20);
  doc.text(meta.institution, M, 66);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10.5);
  doc.setTextColor(...MUTED);
  doc.text(
    [meta.setName, meta.department, meta.period].filter(Boolean).join("  ·  "),
    M, 84,
  );
  doc.setFontSize(8.5);
  doc.text(`Generated ${meta.generatedAt} from the SetHub ledger`, M, 98);
  doc.setDrawColor(...TEAL);
  doc.setLineWidth(1.2);
  doc.line(M, 108, W - M, 108);

  let y = 126;
  const heading = (t: string) => {
    if (y > doc.internal.pageSize.getHeight() - 90) { doc.addPage(); y = 50; }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11.5);
    doc.setTextColor(...INK);
    doc.text(t, M, y);
    y += 8;
  };
  const table = (head: string[], body: (string | number)[][], rightCols: number[] = [], foot?: (string | number)[][]) => {
    autoTable(doc, {
      startY: y,
      head: [head],
      body: body.length ? body : [[{ content: "No records for this period", colSpan: head.length, styles: { textColor: MUTED, fontStyle: "italic" } } as never]],
      foot,
      margin: { left: M, right: M },
      theme: "plain",
      styles: { font: "helvetica", fontSize: 9, textColor: INK, cellPadding: { top: 5, bottom: 5, left: 4, right: 4 }, lineColor: LINE, lineWidth: { bottom: 0.5 } as never },
      headStyles: { fontStyle: "bold", textColor: MUTED, fontSize: 8, fillColor: [246, 244, 236] },
      footStyles: { fontStyle: "bold", fillColor: [246, 244, 236], textColor: INK },
      columnStyles: Object.fromEntries(rightCols.map((i) => [i, { halign: "right" }])),
      // Headings and totals line up with their numbers.
      didParseCell: (h) => {
        if (rightCols.includes(h.column.index)) h.cell.styles.halign = "right";
      },
    });
    // @ts-expect-error lastAutoTable is added by the plugin
    y = (doc.lastAutoTable?.finalY ?? y) + 22;
  };

  if (meta.scope === "full_report") {
    const r = (data ?? {}) as FullReport;
    const s = r.summary;
    heading("Summary");
    table(["", "Amount"], s ? [
      ["Opening balance", money(s.opening_balance)],
      ["Income", money(s.total_income)],
      ["Expenses", money(s.total_expense)],
      ["Net for the period", money(s.net)],
    ] : [], [1], s ? [["Closing balance", money(s.closing_balance)]] : undefined);

    heading("Monthly cash flow");
    table(["Month", "Income", "Expenses", "Net"],
      (r.monthly ?? []).map((m) => [fmtMonth(m.month), money(m.income), money(m.expense), money(Number(m.income) - Number(m.expense))]), [1, 2, 3]);

    heading("By category");
    table(["Category", "Type", "Entries", "Total"],
      (r.by_category ?? []).map((c) => [c.category, humanize(c.direction), c.entries, money(c.total)]), [2, 3]);

    if (r.payments_by_method?.length) {
      heading("Confirmed payments by method");
      table(["Method", "Payments", "Total"], r.payments_by_method.map((p) => [humanize(p.method), p.payments, money(p.total)]), [1, 2]);
    }

    heading("Dues position (as of today)");
    table(["Dues", "Paid / members", "Expected", "Collected", "Outstanding"],
      (r.dues ?? []).map((d) => [
        [d.title, d.period_label].filter(Boolean).join(" · ") + (d.due_date ? `\nDue ${fmtDate(d.due_date)}` : ""),
        `${d.paid_count} / ${d.assigned_count}`, money(d.expected_total), money(d.collected_total), money(d.outstanding),
      ]), [1, 2, 3, 4]);
  } else {
    const totals = listTotals(meta.scope, rows);
    table(
      cols.map((c) => c.label),
      rows.map((row) => cols.map((c) => cell(c, row, meta.currency, false))),
      cols.map((c, i) => (c.type === "money" ? i : -1)).filter((i) => i >= 0),
    );
    if (rows.length) {
      heading(`Totals · ${rows.length} ${rows.length === 1 ? "record" : "records"}`);
      table(["", "Amount"], totals.map((t) => [t.label, money(t.value)]), [1]);
    }
  }

  // Footer on every page
  const pages = doc.getNumberOfPages();
  const H = doc.internal.pageSize.getHeight();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    doc.text(`${meta.institution} · ${meta.setName} · ${def.label}`, M, H - 22);
    doc.text(`Page ${i} of ${pages}`, W - M, H - 22, { align: "right" });
  }

  return doc;
}
