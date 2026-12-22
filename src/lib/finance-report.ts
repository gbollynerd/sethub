/**
 * One description of every financial report, shared by the printable page,
 * the PDF download and the CSV export, so all three show the same columns,
 * labels and totals.
 */

export type ReportScope =
  | "full_report" | "ledger" | "payments" | "dues" | "expenses" | "donations" | "members";

export type ColType = "text" | "date" | "money" | "status" | "number";
export interface Column { key: string; label: string; type?: ColType; /** Friendlier words for stored values. */ names?: Record<string, string> }

export interface ScopeDef {
  value: ReportScope;
  label: string;
  hint: string;
  /** False when the report is a snapshot "as of today" (dates don't filter it). */
  dated: boolean;
  columns: Column[];
}

export const REPORT_SCOPES: ScopeDef[] = [
  { value: "full_report", label: "Financial summary", hint: "Balances, monthly cash flow, categories, dues", dated: true, columns: [] },
  {
    value: "ledger", label: "Full ledger", hint: "Every income and expense line", dated: true,
    columns: [
      { key: "occurred_on", label: "Date", type: "date" },
      { key: "description", label: "Description" },
      { key: "category", label: "Category" },
      { key: "account", label: "Account" },
      { key: "department", label: "Department" },
      { key: "direction", label: "Type", type: "status" },
      { key: "amount", label: "Amount", type: "money" },
    ],
  },
  {
    value: "payments", label: "Payments", hint: "Who paid what, when and how", dated: true,
    columns: [
      { key: "date", label: "Date", type: "date" },
      { key: "member", label: "Member" },
      { key: "dues", label: "For" },
      { key: "method", label: "Method", type: "status" },
      { key: "reference", label: "Reference" },
      { key: "status", label: "Status", type: "status" },
      { key: "amount", label: "Amount", type: "money" },
    ],
  },
  {
    value: "dues", label: "Dues position", hint: "Owed, paid and outstanding per member", dated: false,
    columns: [
      { key: "title", label: "Dues" },
      { key: "member", label: "Member" },
      { key: "due_date", label: "Due", type: "date" },
      { key: "status", label: "Status", type: "status", names: { confirmed: "Paid", partial: "Part paid", pending: "Unpaid" } },
      { key: "amount_due", label: "Owed", type: "money" },
      { key: "amount_paid", label: "Paid", type: "money" },
      { key: "balance", label: "Outstanding", type: "money" },
    ],
  },
  {
    value: "expenses", label: "Expenses", hint: "Vendor, category and who recorded it", dated: true,
    columns: [
      { key: "spent_on", label: "Date", type: "date" },
      { key: "title", label: "Expense" },
      { key: "vendor", label: "Vendor" },
      { key: "category", label: "Category" },
      { key: "recorded_by", label: "Recorded by" },
      { key: "status", label: "Status", type: "status" },
      { key: "amount", label: "Amount", type: "money" },
    ],
  },
  {
    value: "donations", label: "Donations", hint: "Campaign contributions", dated: true,
    columns: [
      { key: "date", label: "Date", type: "date" },
      { key: "campaign", label: "Campaign" },
      { key: "donor", label: "Donor" },
      { key: "status", label: "Status", type: "status" },
      { key: "amount", label: "Amount", type: "money" },
    ],
  },
  {
    value: "members", label: "Member list", hint: "Members with what they still owe", dated: false,
    columns: [
      { key: "name", label: "Name" },
      { key: "email", label: "Email" },
      { key: "nickname", label: "Nickname" },
      { key: "department", label: "Department" },
      { key: "status", label: "Status", type: "status" },
      { key: "joined", label: "Joined", type: "date" },
      { key: "outstanding", label: "Outstanding", type: "money" },
    ],
  },
];

export function scopeDef(scope: string | null | undefined): ScopeDef {
  return REPORT_SCOPES.find((s) => s.value === scope) ?? REPORT_SCOPES[0];
}

export type Row = Record<string, unknown>;

export interface FullReport {
  summary?: { opening_balance: number; total_income: number; total_expense: number; net: number; closing_balance: number; entries: number };
  monthly?: Array<{ month: string; income: number; expense: number }>;
  by_category?: Array<{ category: string; direction: string; total: number; entries: number }>;
  payments_by_method?: Array<{ method: string; payments: number; total: number }>;
  dues?: Array<{ title: string; period_label: string | null; due_date: string | null; expected_total: number; collected_total: number; outstanding: number; assigned_count: number; paid_count: number }>;
}

/** Columns that have at least one value (hides e.g. "Department" when none is used). */
export function usedColumns(cols: Column[], rows: Row[]) {
  return cols.filter((c) => c.type === "money" || rows.some((r) => r[c.key] !== null && r[c.key] !== undefined && r[c.key] !== ""));
}

export const humanize = (v: unknown) =>
  String(v ?? "").replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());

export function fmtDate(v: unknown) {
  if (!v) return "";
  const s = String(v);
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(s) ? `${s}T00:00:00Z` : s);
  if (Number.isNaN(d.getTime())) return s;
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(d);
}

export function fmtMonth(v: string) {
  return new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${v.slice(0, 10)}T00:00:00Z`));
}

/** Money for documents. `symbol` false gives "NGN 12,000.00" (PDF fonts have no ₦). */
export function fmtMoney(v: unknown, currency: string, symbol = true) {
  const n = Number(v ?? 0);
  if (!symbol) {
    return `${currency} ${n.toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  try {
    return new Intl.NumberFormat("en-NG", { style: "currency", currency, minimumFractionDigits: 2 }).format(n);
  } catch {
    return `${currency} ${n.toFixed(2)}`;
  }
}

export function cell(c: Column, r: Row, currency: string, symbol = true) {
  const v = r[c.key];
  if (c.type === "money") return fmtMoney(v, currency, symbol);
  if (c.type === "date") return fmtDate(v);
  if (c.type === "status") return c.names?.[String(v)] ?? humanize(v);
  return v === null || v === undefined ? "" : String(v);
}

/** Totals shown under a list report, in plain words. */
export function listTotals(scope: ReportScope, rows: Row[]): Array<{ label: string; value: number }> {
  const sum = (key: string, pred: (r: Row) => boolean = () => true) =>
    rows.filter(pred).reduce((a, r) => a + Number(r[key] ?? 0), 0);
  switch (scope) {
    case "ledger":
      return [
        { label: "Income", value: sum("amount", (r) => r.direction === "income") },
        { label: "Expenses", value: sum("amount", (r) => r.direction === "expense") },
        { label: "Net", value: sum("amount", (r) => r.direction === "income") - sum("amount", (r) => r.direction === "expense") },
      ];
    case "payments":
    case "donations":
      return [
        { label: "Confirmed", value: sum("amount", (r) => r.status === "confirmed") },
        { label: "Pending", value: sum("amount", (r) => r.status === "pending") },
      ];
    case "dues":
      return [
        { label: "Owed", value: sum("amount_due") },
        { label: "Paid", value: sum("amount_paid") },
        { label: "Outstanding", value: sum("balance", (r) => Number(r.balance) > 0) },
      ];
    case "expenses":
      return [
        { label: "Approved", value: sum("amount", (r) => ["approved", "paid"].includes(String(r.status))) },
        { label: "All recorded", value: sum("amount") },
      ];
    case "members":
      return [{ label: "Outstanding", value: sum("outstanding") }];
    default:
      return [];
  }
}

export function periodLabel(from?: string | null, to?: string | null) {
  if (!from && !to) return "All time";
  if (from && to) return `${fmtDate(from)} – ${fmtDate(to)}`;
  return from ? `From ${fmtDate(from)}` : `Up to ${fmtDate(to)}`;
}

export function fileBase(setName: string, scope: ReportScope, from?: string | null, to?: string | null) {
  const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const period = from || to ? `${from || "start"}_to_${to || "today"}` : new Date().toISOString().slice(0, 10);
  return `${slug(setName)}-${slug(scopeDef(scope).label)}-${period}`;
}

const csvCell = (v: unknown) => {
  if (v === null || v === undefined) return "";
  let s = String(v);
  // Text that starts like a formula runs when a spreadsheet opens it. A leading
  // apostrophe makes it plain text; real numbers (including negatives) are left alone.
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const csvLine = (vals: unknown[]) => vals.map(csvCell).join(",");

/** CSV with friendly headers; amounts stay plain numbers so Excel can sum them. */
export function toReportCsv(scope: ReportScope, data: unknown, currency: string, meta: { title: string; period: string }) {
  const lines: string[] = [csvLine([meta.title]), csvLine([scopeDef(scope).label, meta.period]), ""];
  if (scope === "full_report") {
    const r = (data ?? {}) as FullReport;
    const s = r.summary;
    lines.push("Summary", csvLine(["Item", `Amount (${currency})`]));
    if (s) {
      lines.push(
        csvLine(["Opening balance", s.opening_balance]),
        csvLine(["Income", s.total_income]),
        csvLine(["Expenses", s.total_expense]),
        csvLine(["Net", s.net]),
        csvLine(["Closing balance", s.closing_balance]),
      );
    }
    lines.push("", "Monthly cash flow", csvLine(["Month", `Income (${currency})`, `Expenses (${currency})`, `Net (${currency})`]));
    for (const m of r.monthly ?? []) lines.push(csvLine([fmtMonth(m.month), m.income, m.expense, Number(m.income) - Number(m.expense)]));
    lines.push("", "By category", csvLine(["Category", "Type", "Entries", `Total (${currency})`]));
    for (const c of r.by_category ?? []) lines.push(csvLine([c.category, humanize(c.direction), c.entries, c.total]));
    lines.push("", "Payments by method", csvLine(["Method", "Payments", `Total (${currency})`]));
    for (const p of r.payments_by_method ?? []) lines.push(csvLine([humanize(p.method), p.payments, p.total]));
    lines.push("", "Dues position", csvLine(["Dues", "Period", "Due date", "Members", "Fully paid", `Expected (${currency})`, `Collected (${currency})`, `Outstanding (${currency})`]));
    for (const d of r.dues ?? []) lines.push(csvLine([d.title, d.period_label ?? "", d.due_date ?? "", d.assigned_count, d.paid_count, d.expected_total, d.collected_total, d.outstanding]));
    return lines.join("\n");
  }
  const rows = (Array.isArray(data) ? data : []) as Row[];
  const cols = usedColumns(scopeDef(scope).columns, rows);
  lines.push(csvLine(cols.map((c) => (c.type === "money" ? `${c.label} (${currency})` : c.label))));
  for (const r of rows) {
    lines.push(csvLine(cols.map((c) => (c.type === "money" ? Number(r[c.key] ?? 0) : c.type === "date" ? (r[c.key] ?? "") : c.type === "status" ? (c.names?.[String(r[c.key])] ?? humanize(r[c.key])) : r[c.key]))));
  }
  if (!rows.length) lines.push("No records for this period");
  const totals = listTotals(scope, rows);
  if (totals.length) {
    lines.push("");
    for (const t of totals) lines.push(csvLine([`Total ${t.label.toLowerCase()}`, t.value]));
  }
  return lines.join("\n");
}
