import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requirePlatform } from "@/lib/platform";
import { holds, permLabel } from "@/lib/platform-perms";
import { PlatformShell } from "@/components/platform/platform-shell";
import { LiveSearch, LiveSelect } from "@/components/filters";
import { Pagination } from "@/components/pagination";
import { Badge } from "@/components/ui";
import { auditPhrase } from "@/lib/audit";
import { formatDateTime } from "@/lib/format";

export const metadata = { title: "Logs · SetHub admin" };
export const dynamic = "force-dynamic";

const PER = 20;
type Params = { log?: string; q?: string; type?: string; status?: string; page?: string };
type RequestRow = {
  id: string; kind: "verification" | "school" | "report" | "deletion"; title: string; detail: string | null; asked_by: string | null; created_at: string;
  state: "waiting" | "approved" | "declined" | "withdrawn"; status: string; decided_by: string | null; decided_at: string | null; note: string | null; total: number;
};
type ActionRow = { id: number; created_at: string; actor_name: string | null; action: string; entity_label: string | null; summary: string | null; set_label: string | null; total: number };

const KIND = {
  verification: { label: "Verification", show: "verify", done: "Verified" }, school: { label: "School suggestion", show: "schools", done: "Added" },
  report: { label: "Report or claim", show: "reports", done: "Resolved" }, deletion: { label: "Deletion", show: "deletions", done: "Deleted" },
};
const ACTION: Record<string, string> = {
  "platform.set_opened": "opened a set", "platform.set_created": "created a set", "platform.set_deleted": "deleted a set", "platform.school_deleted": "deleted a school",
  "set.ownership_transferred": "changed who owns a set",
  "platform.admin_added": "added an admin", "platform.admin_changed": "changed an admin's access", "platform.admin_removed": "removed an admin",
};

export default async function PlatformLogsPage({ searchParams }: { searchParams: Promise<Params> }) {
  const access = await requirePlatform();
  const canActions = holds(access, "team.manage");
  const canRequests = holds(access, "sets.verify") || holds(access, "schools.manage") || holds(access, "sets.delete");
  if (!canActions && !canRequests) notFound();
  const sp = await searchParams;
  const log = canRequests && (sp.log !== "admins" || !canActions) ? "requests" : "admins";
  const page = Math.max(1, Math.floor(Number(sp.page)) || 1);
  const supabase = await createClient();
  const range = { p_q: sp.q ?? "", p_limit: PER, p_offset: (page - 1) * PER };
  const { data, error } = log === "requests"
    ? await supabase.rpc("platform_request_log", { ...range, p_kind: sp.type ?? "", p_status: sp.status ?? "" })
    : await supabase.rpc("platform_admin_log", { ...range, p_type: sp.type ?? "" });
  const rows = (data ?? []) as Array<RequestRow | ActionRow>;
  const filtered = Boolean(sp.q || sp.type || sp.status);
  const tab = (key: "requests" | "admins", label: string) => (
    <Link href={`/platform/activity?log=${key}`} aria-current={log === key ? "page" : undefined}
      className={`inline-flex min-h-11 items-center whitespace-nowrap text-sm font-semibold ${log === key ? "text-[var(--color-ink)] shadow-[inset_0_-3px_0_var(--color-brand)]" : "text-[var(--color-muted)] hover:text-[var(--color-ink)]"}`}>{label}</Link>
  );

  return (
    <PlatformShell access={access} active="activity" title="Logs"
      intro={log === "requests" ? "Every request sent to SetHub, who sent it, and what was decided." : "What SetHub admins have done, including which sets they opened. Changes inside a set also show in that set's own audit log; opening one doesn't."}>
      <nav aria-label="Logs" className="mt-5 flex gap-5 border-b border-[var(--color-line)]">
        {canRequests ? tab("requests", "Requests") : null}
        {canActions ? tab("admins", "Admin actions") : null}
      </nav>
      <div key={log} className={`mt-4 grid gap-2 sm:flex ${log === "requests" ? "grid-cols-2" : ""}`}>
        <LiveSearch placeholder={log === "requests" ? "Search set, school or person" : "Search admin, set or detail"} className={`min-w-0 sm:flex-1 ${log === "requests" ? "max-sm:col-span-2" : ""}`} />
        {log === "requests" ? (
          <>
            <LiveSelect name="type" label="Kind of request" allLabel="All requests" className="min-w-0 sm:w-auto" options={(Object.keys(KIND) as Array<keyof typeof KIND>)
              .filter((k) => holds(access, k === "school" ? "schools.manage" : k === "deletion" ? "sets.delete" : "sets.verify")).map((k) => ({ value: k, label: KIND[k].label }))} />
            <LiveSelect name="status" label="Outcome" allLabel="Any outcome" className="min-w-0 sm:w-auto" options={[{ value: "waiting", label: "Waiting" }, { value: "approved", label: "Approved or resolved" }, { value: "declined", label: "Declined" }, { value: "withdrawn", label: "Withdrawn" }]} />
          </>
        ) : (
          <LiveSelect name="type" label="Kind of action" allLabel="All actions" className="min-w-0 sm:w-auto" options={[{ value: "opened", label: "Sets opened" }, { value: "sets", label: "Sets created or deleted" }, { value: "schools", label: "Schools deleted" }, { value: "team", label: "Admin team changes" }, { value: "inside", label: "Changes inside sets" }]} />
        )}
      </div>

      {error ? <p role="alert" className="card-flat mt-4 p-8 text-center text-sm text-[var(--color-muted)]">The log couldn&apos;t be loaded. Reload the page to try again.</p> : rows.length ? (
        <ul className="card-flat mt-4 divide-y divide-[var(--color-line)]">
          {rows.map((r) => <li key={r.id} className="px-4 py-3.5 sm:px-5">{"kind" in r ? <Request r={r} /> : <Action r={r} />}</li>)}
        </ul>
      ) : <p className="card-flat mt-4 px-5 py-10 text-center text-sm text-[var(--color-muted)]">{filtered ? "Nothing matches. Try another search or filter." : page > 1 ? "Nothing on this page." : "Nothing recorded yet."}</p>}
      <Pagination path="/platform/activity" searchParams={sp} page={page} per={PER} total={Number(rows[0]?.total ?? 0)} noun={log === "requests" ? "requests" : "actions"} />
    </PlatformShell>
  );
}

function Request({ r }: { r: RequestRow }) {
  const k = KIND[r.kind];
  const waiting = r.state === "waiting";
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
      <div className="min-w-0 flex-1 basis-64">
        <p className="text-sm"><span className="text-[var(--color-muted)]">{k.label}</span> · <strong className="font-semibold">{r.title}</strong></p>
        {r.detail ? <p className="mt-0.5 line-clamp-2 break-words text-sm text-[var(--color-muted)]">{r.detail}</p> : null}
        <p className="mt-1 text-xs text-[var(--color-muted)]">Sent by {r.asked_by ?? "a deleted account"}, {formatDateTime(r.created_at)}</p>
        {r.decided_at ? <p className="text-xs text-[var(--color-muted)]">{waiting ? "Updated" : "Decided"} by {r.decided_by ?? "a SetHub admin"}, {formatDateTime(r.decided_at)}{r.note ? `. Note: ${r.note}` : ""}</p> : null}
      </div>
      <div className="flex items-center gap-2">
        <Badge tone={waiting ? "caution" : r.state === "approved" ? "positive" : "default"}>{waiting ? "Waiting" : r.state === "approved" ? k.done : r.state === "withdrawn" ? "Withdrawn" : r.kind === "report" ? "Dismissed" : "Declined"}</Badge>
        {waiting ? <Link href={`/platform/sets?show=${k.show}`} className="btn btn-primary btn-sm" aria-label={`Review ${k.label.toLowerCase()}: ${r.title}`}>Review</Link> : null}
      </div>
    </div>
  );
}

function Action({ r }: { r: ActionRow }) {
  // Permission keys in a summary read as their labels.
  const summary = r.summary?.split(", ").map(permLabel).join(", ");
  return (
    <>
      <p className="text-sm"><strong className="font-semibold">{r.actor_name ?? "An admin"}</strong> {ACTION[r.action] ?? auditPhrase(r.action)}{r.entity_label ? <> · {r.entity_label}</> : null}</p>
      <p className="mt-0.5 text-xs text-[var(--color-muted)]">{[formatDateTime(r.created_at), r.set_label, summary].filter(Boolean).join(" · ")}</p>
    </>
  );
}
