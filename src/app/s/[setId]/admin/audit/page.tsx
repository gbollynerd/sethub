import { redirect } from "next/navigation";
import { Pagination } from "@/components/pagination";
import { readPaging } from "@/lib/paging";
import { createClient } from "@/lib/supabase/server";
import { can, getWorkspace } from "@/lib/workspace";
import { Badge, EmptyState, PageHeader, Table, Td, Tr } from "@/components/ui";
import { formatDateTime, relativeTime } from "@/lib/format";

export const metadata = { title: "Audit log" };
export const dynamic = "force-dynamic";

export default async function AuditPage({
  params,
  searchParams,
}: {
  params: Promise<{ setId: string }>;
  searchParams: Promise<{ page?: string; q?: string }>;
}) {
  const { setId } = await params;
  const sp = await searchParams;
  const ws = await getWorkspace(setId);
  if (!can(ws, "audit.view")) redirect(`/s/${setId}`);

  const supabase = await createClient();
  const pg = readPaging(sp, { allowed: [50], defaultPer: 50 });
  let query = supabase
    .from("audit_log")
    .select("id, action, entity_type, entity_label, summary, actor_name, created_at", { count: "exact" })
    .eq("set_id", setId)
    .order("created_at", { ascending: false })
    .range(pg.from, pg.to);
  if (sp.q) query = query.ilike("action", `%${sp.q}%`);

  const { data: entries, count: entriesTotal } = await query;

  return (
    <div className="mx-auto max-w-[76rem]">
      <PageHeader
        eyebrow={ws.set.name}
        title="Audit log"
        description="A record of administrative actions, such as approvals, expenses and permission changes, with the time each happened."
      />

      <form className="card mb-5 flex gap-3 p-4">
        <input name="q" aria-label="Filter the audit log" defaultValue={sp.q ?? ""} placeholder="Filter by action, e.g. finance" className="field" />
        <button className="btn btn-primary btn-sm shrink-0">Filter</button>
      </form>

      {!entries?.length ? (
        <EmptyState icon="document" title="Nothing logged yet" description="Administrative actions are recorded here as they happen." />
      ) : (
        <Table headers={["When", "Action", "Who", "What", "Detail"]}>
          {entries.map((e) => (
            <Tr key={e.id}>
              <Td className="whitespace-nowrap text-[var(--color-muted)]">
                {formatDateTime(e.created_at)}
                <span className="block text-xs text-[var(--color-subtle)]">{relativeTime(e.created_at)}</span>
              </Td>
              <Td><Badge>{e.action.replace(/\./g, " ")}</Badge></Td>
              <Td className="font-medium">{e.actor_name ?? "System"}</Td>
              <Td className="max-w-[12rem] truncate text-[var(--color-muted)]">
                {e.entity_label ?? e.entity_type ?? "—"}
              </Td>
              <Td className="max-w-[18rem] truncate text-[var(--color-muted)]">{e.summary ?? "—"}</Td>
            </Tr>
          ))}
        </Table>
      )}
      <Pagination path={`/s/${setId}/admin/audit`} searchParams={sp as Record<string, string | undefined>} page={pg.page} per={pg.per} total={entriesTotal ?? 0} noun="entries" />
    </div>
  );
}
