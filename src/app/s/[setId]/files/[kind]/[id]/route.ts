import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * Opens a stored file (document or financial statement). The row is read with
 * the viewer's own permissions, so RLS decides who may open it; the file is
 * then served through a short-lived signed link.
 */
const SOURCES = {
  document: { table: "documents", bucket: "documents" },
  statement: { table: "financial_statements", bucket: "documents" },
} as const;

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ setId: string; kind: string; id: string }> },
) {
  const { setId, kind, id } = await params;
  const source = SOURCES[kind as keyof typeof SOURCES];
  if (!source) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const supabase = await createClient();
  const { data: row } = await supabase
    .from(source.table)
    .select("storage_path, file_name")
    .eq("id", id)
    .eq("set_id", setId)
    .maybeSingle();
  if (!row?.storage_path) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const { data, error } = await supabase.storage
    .from(source.bucket)
    .createSignedUrl(row.storage_path as string, 300, { download: (row.file_name as string) ?? true });
  if (error || !data?.signedUrl) return NextResponse.json({ error: "File unavailable" }, { status: 404 });

  return NextResponse.redirect(data.signedUrl, 302);
}
