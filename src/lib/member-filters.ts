// Column filters for the Manage members table. Shared by the server page
// (which applies them) and the client filter builder (which edits them).
// All filters live in one `f` search param so pagination keeps them.

export type FilterKind = "text" | "choice" | "date";

export type FilterColumn = {
  key: string;
  label: string;
  kind: FilterKind;
  /** Values to pick from, for choice columns. */
  choices?: string[];
  /** Limit the conditions offered (default: all for the kind). */
  ops?: FilterOp[];
};

export function opsFor(col: FilterColumn) {
  return OPS_BY_KIND[col.kind].filter((o) => !col.ops || col.ops.includes(o.op));
}

export type FilterOp =
  | "contains" | "not_contains" | "is" | "is_not" | "empty" | "not_empty"
  | "within" | "older" | "never";

export type MemberFilter = { col: string; op: FilterOp; value: string };

const OPS: FilterOp[] = ["contains", "not_contains", "is", "is_not", "empty", "not_empty", "within", "older", "never"];

export const OPS_BY_KIND: Record<FilterKind, Array<{ op: FilterOp; label: string; needsValue: boolean }>> = {
  text: [
    { op: "contains", label: "contains", needsValue: true },
    { op: "not_contains", label: "doesn't contain", needsValue: true },
    { op: "empty", label: "is empty", needsValue: false },
    { op: "not_empty", label: "is not empty", needsValue: false },
  ],
  choice: [
    { op: "is", label: "is", needsValue: true },
    { op: "is_not", label: "is not", needsValue: true },
    { op: "empty", label: "is not set", needsValue: false },
    { op: "not_empty", label: "is set", needsValue: false },
  ],
  date: [
    { op: "within", label: "in the last", needsValue: true },
    { op: "older", label: "more than", needsValue: true },
    { op: "never", label: "never", needsValue: false },
  ],
};

export const DAY_CHOICES = [
  { value: "1", label: "24 hours" },
  { value: "7", label: "7 days" },
  { value: "30", label: "30 days" },
  { value: "90", label: "3 months" },
  { value: "180", label: "6 months" },
  { value: "365", label: "a year" },
];

export function encodeFilters(filters: MemberFilter[]): string {
  return filters.map((f) => [f.col, f.op, f.value].map(encodeURIComponent).join(":")).join(",");
}

export function decodeFilters(raw: string | undefined | null, columns: FilterColumn[]): MemberFilter[] {
  if (!raw) return [];
  const keys = new Set(columns.map((c) => c.key));
  return raw
    .split(",")
    .map((part) => {
      const [col, op, value = ""] = part.split(":").map((x) => {
        try { return decodeURIComponent(x); } catch { return x; }
      });
      return { col, op: op as FilterOp, value };
    })
    .filter((f) => {
      const col = columns.find((c) => c.key === f.col);
      return keys.has(f.col) && OPS.includes(f.op) && !!col && opsFor(col).some((o) => o.op === f.op);
    })
    .slice(0, 10);
}

export function describeFilter(f: MemberFilter, columns: FilterColumn[]): string {
  const col = columns.find((c) => c.key === f.col);
  if (!col) return "";
  const op = OPS_BY_KIND[col.kind].find((o) => o.op === f.op);
  if (!op) return "";
  if (col.kind === "date") {
    if (f.op === "never") return `${col.label}: never`;
    const days = DAY_CHOICES.find((d) => d.value === f.value)?.label ?? `${f.value} days`;
    return f.op === "within" ? `${col.label} in the last ${days}` : `${col.label} more than ${days} ago`;
  }
  return op.needsValue ? `${col.label} ${op.label} “${f.value}”` : `${col.label} ${op.label}`;
}

/** True when a row value passes one filter. Dates are ISO strings. */
export function passes(value: string | null | undefined, kind: FilterKind, f: MemberFilter, now = Date.now()): boolean {
  const v = (value ?? "").trim();
  switch (f.op) {
    case "empty": return !v;
    case "not_empty": return !!v;
    case "contains": return v.toLowerCase().includes(f.value.toLowerCase());
    case "not_contains": return !v.toLowerCase().includes(f.value.toLowerCase());
    case "is": return v.toLowerCase() === f.value.toLowerCase();
    case "is_not": return v.toLowerCase() !== f.value.toLowerCase();
    case "never": return !v;
    case "within":
    case "older": {
      if (kind !== "date" || !v) return false;
      const days = Number(f.value) || 0;
      const age = now - new Date(v).getTime();
      return f.op === "within" ? age <= days * 86_400_000 : age > days * 86_400_000;
    }
  }
}
