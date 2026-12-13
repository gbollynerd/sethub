"use client";

import { useState } from "react";
import { IconDocument, IconDownload } from "@/components/icons";
import { REPORT_SCOPES, type ReportScope } from "@/lib/finance-report";
import type { SetDepartment } from "@/lib/types";

type Format = "pdf" | "csv" | "json";

/**
 * Pick the report, period and format. PDF opens the report as a document
 * (download the PDF or print it from there); CSV and JSON download straight
 * away. The permission check lives in the database.
 */
export function ExportPanel({ setId, departments }: { setId: string; departments: SetDepartment[] }) {
  const [scope, setScope] = useState<ReportScope>("full_report");
  const [format, setFormat] = useState<Format>("pdf");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [department, setDepartment] = useState("");

  const active = REPORT_SCOPES.find((s) => s.value === scope)!;
  const badRange = Boolean(from && to && from > to);

  const query = (fmt?: string) => {
    const q = new URLSearchParams({ scope });
    if (fmt) q.set("format", fmt);
    if (active.dated && from) q.set("from", from);
    if (active.dated && to) q.set("to", to);
    if (department) q.set("department", department);
    return q.toString();
  };
  const documentHref = `/print/finance/${setId}?${query()}`;
  const downloadHref = `/api/sets/${setId}/finance/export?${query(format)}`;

  return (
    <div>
      <p className="field-label">Report</p>
      <div className="grid gap-2 sm:grid-cols-2">
        {REPORT_SCOPES.map((s) => (
          <button
            key={s.value}
            type="button"
            onClick={() => setScope(s.value)}
            aria-pressed={scope === s.value}
            className={`rounded-[var(--radius-md)] border p-3 text-left transition ${
              scope === s.value
                ? "border-[var(--color-brand)] bg-[var(--color-brand-soft)]"
                : "border-[var(--color-line)] hover:border-[var(--color-line-strong)]"
            }`}
          >
            <span className="block text-sm font-semibold">{s.label}</span>
            <span className="block text-xs text-[var(--color-muted)]">{s.hint}</span>
          </button>
        ))}
      </div>

      {active.dated ? (
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div>
            <label className="field-label" htmlFor="exp-from">From</label>
            <input id="exp-from" type="date" className="field" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div>
            <label className="field-label" htmlFor="exp-to">To</label>
            <input id="exp-to" type="date" className="field" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} />
          </div>
          <p className="text-xs text-[var(--color-subtle)] sm:col-span-2">Leave both empty for all time.</p>
        </div>
      ) : (
        <p className="mt-4 text-xs text-[var(--color-subtle)]">{active.label} shows where things stand today, so it has no date range.</p>
      )}

      {departments.length ? (
        <div className="mt-3">
          <label className="field-label" htmlFor="exp-dept">Department</label>
          <select id="exp-dept" className="field" value={department} onChange={(e) => setDepartment(e.target.value)}>
            <option value="">Whole set</option>
            {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </div>
      ) : null}

      <div className="mt-4">
        <p className="field-label">Format</p>
        <div className="flex flex-wrap gap-2">
          {([
            { value: "pdf", label: "PDF document" },
            { value: "csv", label: "Excel (CSV)" },
            { value: "json", label: "JSON" },
          ] as const).map((f) => (
            <button
              key={f.value}
              type="button"
              onClick={() => setFormat(f.value)}
              aria-pressed={format === f.value}
              className={`btn btn-sm ${format === f.value ? "btn-primary" : "btn-ghost"}`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs text-[var(--color-subtle)]">
          {format === "pdf"
            ? "Opens the report as a document. Download it as a PDF or print it from there."
            : format === "csv"
              ? "Opens in Excel, Numbers or Google Sheets. Amounts stay as numbers so you can add them up."
              : "Raw data, for developers or other tools."}
        </p>
      </div>

      {badRange ? (
        <p className="mt-4 text-sm text-[var(--color-critical-ink)]">The start date is after the end date.</p>
      ) : format === "pdf" ? (
        <a href={documentHref} target="_blank" rel="noreferrer" className="btn btn-primary mt-5 w-full">
          <IconDocument size={16} /> Open {active.label.toLowerCase()} (PDF)
        </a>
      ) : (
        <a href={downloadHref} className="btn btn-primary mt-5 w-full">
          <IconDownload size={16} /> Download {active.label.toLowerCase()} ({format.toUpperCase()})
        </a>
      )}
    </div>
  );
}
