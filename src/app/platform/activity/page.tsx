import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requirePlatform } from "@/lib/platform";
import { permLabel } from "@/lib/platform-perms";
import { PlatformShell } from "@/components/platform/platform-shell";
import { relativeTime, titleCase } from "@/lib/format";

export const metadata = { title: "Activity · SetHub admin" };
export const dynamic = "force-dynamic";

const LABEL: Record<string, string> = {
  "platform.set_opened": "Opened a set", "platform.set_created": "Created a set", "platform.set_deleted": "Deleted a set",
  "platform.school_deleted": "Deleted a school", "platform.admin_added": "Added an admin",
  "platform.admin_changed": "Changed an admin's access", "platform.admin_removed": "Removed an admin",
};
const PER = 50;

export default async function PlatformActivityPage({ searchParams }: { searchParams: Promise<{ before?: string }> }) {
  const access = await requirePlatform("team.manage");
  const before = Number((await searchParams).before) || null;
  const { data } = await (await createClient()).rpc("platform_activity", { p_limit: PER, p_before: before });
  const rows = (data ?? []) as Array<{ id: number; created_at: string; actor_name: string | null; action: string; entity_label: string | null; summary: string | null; set_label: string | null }>;
  // Permission keys in a summary read as their labels.
  const readable = (s: string) => s.split(", ").map(permLabel).join(", ");

  return (
    <PlatformShell access={access} active="activity" title="Activity"
      intro="What SetHub admins have done, including which sets they opened. Changes inside a set also show in that set's own audit log; opening one doesn't.">
      {rows.length ? (
        <ul className="card mt-6 divide-y divide-[var(--color-line)] overflow-hidden p-0">
          {rows.map((r) => (
            <li key={r.id} className="px-4 py-3.5 sm:px-5">
              <p className="text-sm">
                <strong className="font-semibold">{r.actor_name ?? "An admin"}</strong> · {LABEL[r.action] ?? titleCase(r.action.replace(/[._]/g, " "))}
                {r.entity_label ? <> · {r.entity_label}</> : null}
              </p>
              <p className="mt-0.5 text-xs text-[var(--color-subtle)]">
                {[relativeTime(r.created_at), r.set_label, r.summary ? readable(r.summary) : null].filter(Boolean).join(" · ")}
              </p>
            </li>
          ))}
        </ul>
      ) : <p className="card mt-6 px-5 py-8 text-center text-sm text-[var(--color-muted)]">Nothing recorded yet.</p>}
      {rows.length === PER ? <Link href={`/platform/activity?before=${rows[rows.length - 1].id}`} className="btn btn-ghost btn-sm mt-4">Older activity</Link> : null}
    </PlatformShell>
  );
}
