import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getWorkspace } from "@/lib/workspace";
import { Avatar, PageHeader } from "@/components/ui";
import { BirthdayVisibility } from "@/components/celebrations/birthday-visibility";
import type { BirthdayRow } from "@/components/dashboard/celebrations-card";
import { countdownLabel } from "@/lib/set-settings";

export const metadata = { title: "Birthdays" };
export const dynamic = "force-dynamic";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export default async function BirthdaysPage({ params }: { params: Promise<{ setId: string }> }) {
  const { setId } = await params;
  const ws = await getWorkspace(setId);
  const supabase = await createClient();

  const [{ data }, { data: me }, { data: priv }] = await Promise.all([
    supabase.rpc("set_birthdays", { p_set: setId, p_days: 366 }),
    supabase.from("profiles").select("date_of_birth").eq("id", ws.userId).maybeSingle(),
    supabase.from("profile_privacy").select("date_of_birth").eq("user_id", ws.userId).maybeSingle(),
  ]);

  const rows = (data ?? []) as Array<BirthdayRow & { next_date: string }>;
  const today = rows.filter((r) => r.is_today);
  const week = rows.filter((r) => !r.is_today && r.days_until <= 7);
  const later = rows.filter((r) => r.days_until > 7);

  // Group the rest by the month of their next birthday, in calendar order from now.
  const groups = new Map<string, typeof later>();
  for (const r of later) {
    const d = new Date(`${r.next_date}T12:00:00Z`);
    const k = `${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
    groups.set(k, [...(groups.get(k) ?? []), r]);
  }

  const visible = ["public", "set_members"].includes((priv?.date_of_birth as string | undefined) ?? "set_members");

  const Row = ({ r }: { r: (typeof rows)[number] }) => (
    <li>
      <Link href={`/s/${setId}/people/${r.membership_id}`} className="flex items-center gap-3 rounded-[var(--radius-md)] p-2 transition hover:bg-[var(--color-surface-2)]">
        <Avatar name={r.name} src={r.avatar_url} size={40} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">{r.name}</span>
          <span className="block text-xs text-[var(--color-subtle)]">🎂 {MONTHS[r.birth_month - 1].slice(0, 3)} {r.birth_day}</span>
        </span>
        <span className={`chip shrink-0 ${r.is_today ? "chip-brand" : ""}`}>{countdownLabel(r.days_until)}</span>
      </Link>
    </li>
  );

  return (
    <div className="mx-auto max-w-[76rem]">
      <PageHeader eyebrow={ws.set.name} title="Birthdays" description="Upcoming birthdays in your set. Only members who choose to share appear here, and only the day and month." />

      <div className="mb-6">
        <BirthdayVisibility userId={ws.userId} hasBirthday={Boolean(me?.date_of_birth)} visible={visible} />
      </div>

      {today.length ? (
        <section className="mb-6">
          <h2 className="t-h3 mb-2">Today 🎉</h2>
          <ul className="space-y-2">
            {today.map((r) => (
              <li key={r.membership_id} className="celebrate-banner flex items-center gap-3 rounded-[var(--radius-md)] p-3.5">
                <Avatar name={r.name} src={r.avatar_url} size={44} ring href={`/s/${setId}/people/${r.membership_id}`} />
                <Link href={`/s/${setId}/people/${r.membership_id}`} className="min-w-0 flex-1 truncate font-display font-semibold">{r.name}</Link>
                <Link href={`/s/${setId}/people/${r.membership_id}#cards`} className="btn btn-sm shrink-0 bg-white text-[var(--color-brand-fixed)]">
                  {r.membership_id === ws.membershipId ? "See cards" : "Send a card"}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {week.length ? (
        <section className="mb-6">
          <h2 className="t-h3 mb-1">This week</h2>
          <ul className="card divide-y divide-[var(--color-line)] p-1.5">{week.map((r) => <Row key={r.membership_id} r={r} />)}</ul>
        </section>
      ) : null}

      {Array.from(groups.entries()).map(([label, list]) => (
        <section key={label} className="mb-6">
          <h2 className="t-h3 mb-1">{label}</h2>
          <ul className="card divide-y divide-[var(--color-line)] p-1.5">{list.map((r) => <Row key={r.membership_id} r={r} />)}</ul>
        </section>
      ))}

      {rows.length === 0 ? (
        <p className="card p-6 text-center text-sm text-[var(--color-muted)]">
          No birthdays shared yet. Add yours under Account and encourage classmates to do the same.
        </p>
      ) : null}
    </div>
  );
}
