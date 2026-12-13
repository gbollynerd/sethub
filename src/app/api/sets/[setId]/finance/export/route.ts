import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { fileBase, periodLabel, scopeDef, toReportCsv, REPORT_SCOPES, type ReportScope } from "@/lib/finance-report";

/**
 * Financial export. The database function does the permission check
 * (`finance.export`) and the row shaping; this handler only serialises.
 *
 *   GET /api/sets/:setId/finance/export?scope=ledger&format=csv&from=2026-01-01
 *
 * CSV uses the same columns and labels as the printable/PDF report, with a
 * UTF-8 marker so Excel shows ₦ and names correctly. Amounts stay numbers.
 * On an error the browser goes back to Reports with the reason shown.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ setId: string }> }) {
  const { setId } = await params;
  const url = new URL(request.url);
  const back = (msg: string) =>
    NextResponse.redirect(new URL(`/s/${setId}/finances/reports?export_error=${encodeURIComponent(msg)}`, url.origin), 303);

  const scope = (url.searchParams.get("scope") ?? "full_report") as ReportScope;
  if (!REPORT_SCOPES.some((s) => s.value === scope)) return back(`Unknown report "${scope}".`);
  const def = scopeDef(scope);
  const format = url.searchParams.get("format") === "json" ? "json" : "csv";
  const from = def.dated ? url.searchParams.get("from") || null : null;
  const to = def.dated ? url.searchParams.get("to") || null : null;
  if (from && to && from > to) return back("The start date is after the end date.");
  const departmentId = url.searchParams.get("department") || null;

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(new URL(`/login?next=/s/${setId}/finances/reports`, url.origin), 303);

  const [{ data, error }, { data: set }] = await Promise.all([
    supabase.rpc("finance_export_data", {
      p_set_id: setId, p_scope: scope, p_from: from, p_to: to, p_department_id: departmentId,
    }),
    supabase.from("sets").select("name, currency, institutions ( name )").eq("id", setId).maybeSingle(),
  ]);
  if (error) return back(error.message.includes("permission") ? "You don't have permission to export financial data." : error.message);

  const setName = (set?.name as string) ?? "set";
  const institution = (set?.institutions as unknown as { name?: string } | null)?.name ?? "";
  const currency = (set?.currency as string) ?? "NGN";
  const base = fileBase(setName, scope, from, to);

  // Record the export so the audit trail shows who pulled what.
  await supabase.from("finance_exports").insert({
    set_id: setId,
    department_id: departmentId,
    scope,
    format,
    period_start: from,
    period_end: to,
    status: "ready",
    row_count: Array.isArray(data) ? data.length : null,
    file_name: `${base}.${format}`,
    requested_by: user.id,
    completed_at: new Date().toISOString(),
  });

  if (format === "json") {
    return new NextResponse(JSON.stringify(data, null, 2), {
      headers: {
        "content-type": "application/json; charset=utf-8",
        "content-disposition": `attachment; filename="${base}.json"`,
        "cache-control": "no-store",
      },
    });
  }

  const csv = toReportCsv(scope, data, currency, {
    title: [institution, setName].filter(Boolean).join(" — "),
    period: def.dated ? periodLabel(from, to) : "As of today",
  });
  return new NextResponse(`﻿${csv}`, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${base}.csv"`,
      "cache-control": "no-store",
    },
  });
}
