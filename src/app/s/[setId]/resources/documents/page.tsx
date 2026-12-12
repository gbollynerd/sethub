import Link from "next/link";
import { Pagination } from "@/components/pagination";
import { readPaging } from "@/lib/paging";
import { createClient } from "@/lib/supabase/server";
import { can, getWorkspace } from "@/lib/workspace";
import { Badge, EmptyState, PageHeader, Table, Td, Tr } from "@/components/ui";
import { IconDocument, IconDownload, IconUpload } from "@/components/icons";
import { first } from "@/lib/rows";
import { formatDate, titleCase } from "@/lib/format";
import { Alert } from "@/components/forms";
import { RemoveOwnItem } from "@/components/resources/review-actions";
import { RESOURCE_STATUS, visibleTo, type ResourceStatus } from "@/lib/resource-status";

export const metadata = { title: "Documents" };
export const dynamic = "force-dynamic";

const CATEGORIES = [
  "", "constitution", "minutes", "financial", "project", "election",
  "correspondence", "form", "historical", "policy", "general",
];

export default async function DocumentsPage({
  params,
  searchParams,
}: {
  params: Promise<{ setId: string }>;
  searchParams: Promise<{ page?: string; category?: string; submitted?: string }>;
}) {
  const { setId } = await params;
  const sp = await searchParams;
  const ws = await getWorkspace(setId);
  const supabase = await createClient();
  const pg = readPaging(sp, { allowed: [30], defaultPer: 30 });

  let query = supabase
    .from("documents")
    .select("id, title, description, category, file_name, mime_type, byte_size, version, created_at, status, review_note, uploaded_by, storage_path, set_departments ( name ), profiles!documents_uploaded_by_fkey ( display_name )", { count: "exact" })
    .eq("set_id", setId)
    // Shared documents, plus anything I added that's still waiting (or wasn't approved).
    .or(visibleTo(ws.userId))
    .order("created_at", { ascending: false })
    .range(pg.from, pg.to);
  if (sp.category) query = query.eq("category", sp.category);

  const { data: documents, count: documentsTotal } = await query;
  const canManage = can(ws, "documents.manage");
  const { count: waitingCount } = canManage
    ? await supabase.from("documents").select("id", { count: "exact", head: true }).eq("set_id", setId).eq("status", "pending")
    : { count: 0 };

  return (
    <div className="mx-auto max-w-[76rem]">
      <PageHeader
        eyebrow={ws.set.name}
        title="Documents"
        description="The constitution, minutes, financial statements and election records."
        action={
          <Link href={`/s/${setId}/resources/documents/new`} className="btn btn-primary btn-sm">
            <IconUpload size={15} /> Upload
          </Link>
        }
      />

      {sp.submitted ? (
        <div className="mb-4"><Alert tone="success">Sent for approval. Everyone in the set will see it once an admin approves it.</Alert></div>
      ) : null}
      {canManage && waitingCount ? (
        <Link href={`/s/${setId}/resources/review`} className="mb-4 flex items-center justify-between gap-3 rounded-[var(--radius-md)] bg-[var(--color-caution-soft)] px-4 py-3 text-sm font-semibold text-[var(--color-caution-ink)]">
          {waitingCount} document{waitingCount === 1 ? "" : "s"} waiting for your approval
          <span>Review →</span>
        </Link>
      ) : null}

      <div className="mb-5 flex flex-wrap gap-2">
        {CATEGORIES.map((c) => (
          <Link
            key={c || "all"}
            href={c ? `/s/${setId}/resources/documents?category=${c}` : `/s/${setId}/resources/documents`}
            className={`chip transition ${(sp.category ?? "") === c ? "chip-brand" : "hover:border-[var(--color-ink)]"}`}
          >
            {c ? titleCase(c) : "All documents"}
          </Link>
        ))}
      </div>

      {!documents?.length ? (
        <EmptyState
          icon="document"
          title="No documents yet"
          description="Upload documents such as the constitution and meeting minutes."
        />
      ) : (
        <Table headers={["Document", "Category", "Scope", "Uploaded", "Size", ""]}>
          {documents.map((d) => {
            const dept = first(d.set_departments) as { name: string } | null;
            const uploader = first(d.profiles) as { display_name: string | null } | null;
            return (
              <Tr key={d.id}>
                <Td>
                  <span className="flex items-center gap-3">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[var(--radius-sm)] bg-[var(--color-brand-soft)] text-[var(--color-brand-dark)]">
                      <IconDocument size={17} />
                    </span>
                    <span className="min-w-0">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="truncate font-medium">{d.title}</span>
                        {d.status !== "approved" ? (
                          <Badge tone={RESOURCE_STATUS[d.status as ResourceStatus].tone}>{RESOURCE_STATUS[d.status as ResourceStatus].label}</Badge>
                        ) : null}
                      </span>
                      <span className="block truncate text-xs text-[var(--color-subtle)]">
                        {d.file_name}{d.version > 1 ? ` · v${d.version}` : ""}
                      </span>
                      {d.status === "rejected" && d.review_note ? (
                        <span className="block text-xs text-[var(--color-critical-ink)]">{d.review_note as string}</span>
                      ) : null}
                    </span>
                  </span>
                </Td>
                <Td><Badge>{titleCase(d.category)}</Badge></Td>
                <Td>{dept ? <Badge tone="plum">{dept.name}</Badge> : <span className="text-[var(--color-subtle)]">Set-wide</span>}</Td>
                <Td className="whitespace-nowrap text-[var(--color-muted)]">
                  {formatDate(d.created_at)}
                  {uploader?.display_name ? (
                    <span className="block text-xs text-[var(--color-subtle)]">{uploader.display_name}</span>
                  ) : null}
                </Td>
                <Td className="tabular whitespace-nowrap text-[var(--color-muted)]">
                  {d.byte_size ? `${(Number(d.byte_size) / 1024 / 1024).toFixed(1)} MB` : "—"}
                </Td>
                <Td className="text-right">
                  <span className="inline-flex items-center gap-1">
                    <a href={`/s/${setId}/files/document/${d.id}`} className="btn btn-quiet btn-sm"><IconDownload size={14} /> Download</a>
                    {canManage || d.uploaded_by === ws.userId ? (
                      <RemoveOwnItem table="documents" id={d.id as string} bucket="documents" path={d.storage_path as string} label={`"${d.title}"`} />
                    ) : null}
                  </span>
                </Td>
              </Tr>
            );
          })}
        </Table>
      )}
      <Pagination path={`/s/${setId}/resources/documents`} searchParams={sp as Record<string, string | undefined>} page={pg.page} per={pg.per} total={documentsTotal ?? 0} noun="documents" />
    </div>
  );
}
