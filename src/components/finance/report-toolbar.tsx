"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { IconDocument, IconDownload } from "@/components/icons";
import type { PdfMeta } from "@/components/finance/report-pdf";

/** Back / Print / Download PDF / Download CSV for the report document. */
export function ReportToolbar({
  back, csvHref, data, meta,
}: {
  back: string;
  csvHref: string;
  data: unknown;
  meta: Omit<PdfMeta, "generatedAt">;
}) {
  const [busy, setBusy] = useState(false);
  const [generated, setGenerated] = useState("");

  // "Generated …" in the reader's own time zone.
  useEffect(() => {
    const now = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true }).format(new Date());
    setGenerated(now);
    const el = document.querySelector("[data-generated]");
    if (el) el.textContent = `Generated ${now} · prepared from the SetHub ledger`;
  }, []);

  const pdf = async () => {
    setBusy(true);
    try {
      const { downloadReportPdf } = await import("@/components/finance/report-pdf");
      // All-time reports are named by today's date: use the reader's own date, not the server's (UTC).
      const d = new Date();
      const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      const fileName = meta.fileName.replace(/\d{4}-\d{2}-\d{2}$/, (m) => (meta.fileName.includes("_to_") ? m : today));
      downloadReportPdf({ ...meta, fileName, generatedAt: generated }, data);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="no-print mb-4 flex flex-wrap items-center gap-2">
      <Link href={back} className="btn btn-quiet btn-sm">← Reports</Link>
      <span className="flex-1" />
      <button type="button" onClick={() => window.print()} className="btn btn-ghost btn-sm">
        <IconDocument size={15} /> Print
      </button>
      <a href={csvHref} className="btn btn-ghost btn-sm">
        <IconDownload size={15} /> CSV (Excel)
      </a>
      <button type="button" onClick={pdf} disabled={busy} className="btn btn-primary btn-sm">
        <IconDownload size={15} /> {busy ? "Preparing…" : "Download PDF"}
      </button>
    </div>
  );
}
