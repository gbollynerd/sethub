import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requirePlatform } from "@/lib/platform";
import { holds } from "@/lib/platform-perms";
import { PlatformShell } from "@/components/platform/platform-shell";
import { LiveSearch } from "@/components/filters";
import { Avatar, Badge } from "@/components/ui";
import { formatDate, plural } from "@/lib/format";

export const metadata = { title: "People · SetHub admin" };
export const dynamic = "force-dynamic";

const PER = 25;
type Person = {
  user_id: string; display_name: string; email: string; avatar_url: string | null; joined_at: string; last_sign_in: string | null; is_admin: boolean;
  sets: Array<{ set_id: string; membership_id: string; label: string; status: string; owner: boolean }>; total: number;
};

export default async function PlatformPeoplePage({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const access = await requirePlatform("people.view");
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const { data } = await (await createClient()).rpc("platform_people", { p_q: sp.q ?? "", p_limit: PER, p_offset: (page - 1) * PER });
  const people = (data ?? []) as Person[];
  const total = Number(people[0]?.total ?? 0);
  const canOpen = holds(access, "sets.manage");
  const link = (n: number) => `/platform/people?${new URLSearchParams({ ...(sp.q ? { q: sp.q } : {}), page: String(n) })}`;

  return (
    <PlatformShell access={access} active="people" title="People" intro="Every SetHub account, newest first, and the sets each one belongs to.">
      <div className="card mt-6 p-3"><LiveSearch placeholder="Name or email" label="Search people by name or email" /></div>
      <p className="mt-4 text-sm text-[var(--color-muted)]" role="status">{plural(total, "account")}</p>
      {people.length ? (
        <ul className="card mt-2 divide-y divide-[var(--color-line)] overflow-hidden p-0">
          {people.map((p) => (
            <li key={p.user_id} className="flex flex-wrap items-start gap-3.5 px-4 py-4 sm:px-5">
              <Avatar name={p.display_name || p.email} src={p.avatar_url} size={40} />
              <div className="min-w-0 flex-1 basis-56">
                <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                  {p.display_name || "No name yet"} {p.is_admin ? <Badge tone="plum" icon="shield">SetHub admin</Badge> : null}
                </p>
                <p className="break-all text-sm text-[var(--color-muted)]">{p.email}</p>
                <p className="mt-0.5 text-xs text-[var(--color-subtle)]">Joined {formatDate(p.joined_at)} · {p.last_sign_in ? `last signed in ${formatDate(p.last_sign_in)}` : "never signed in"}</p>
              </div>
              <ul className="flex w-full flex-col gap-1.5 text-sm sm:w-auto sm:max-w-[22rem]">
                {p.sets.length ? p.sets.map((s) => (
                  <li key={s.set_id} className="flex flex-wrap items-center gap-1.5">
                    {canOpen ? <Link href={`/s/${s.set_id}/people/${s.membership_id}`} className="link">{s.label}</Link> : <span>{s.label}</span>}
                    {s.owner ? <Badge tone="brand">Owner</Badge> : null}
                    {s.status !== "active" ? <Badge tone="caution">{s.status}</Badge> : null}
                  </li>
                )) : <li className="text-[var(--color-subtle)]">Not in a set</li>}
              </ul>
            </li>
          ))}
        </ul>
      ) : <p className="card mt-2 px-5 py-8 text-center text-sm text-[var(--color-muted)]">{sp.q ? "Nobody matches that name or email." : "No accounts on this page."}</p>}
      {total > PER ? (
        <nav className="mt-4 flex items-center justify-between gap-3 text-sm" aria-label="Pages">
          {page > 1 ? <Link className="btn btn-ghost btn-sm" href={link(page - 1)}>← Previous</Link> : <span />}
          <span className="text-[var(--color-muted)]">Page {page} of {Math.ceil(total / PER)}</span>
          {page * PER < total ? <Link className="btn btn-ghost btn-sm" href={link(page + 1)}>Next →</Link> : <span />}
        </nav>
      ) : null}
    </PlatformShell>
  );
}
