import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Logo } from "@/components/brand";

export const metadata = { title: "Numbers · SetHub admin" };
export const dynamic = "force-dynamic";

type Week = { week: string; signups: number; joins: number; messages: number; posters: number; sets?: number };
type SetRow = {
  id?: string; name?: string; school: string; verified: boolean; members: number; pending?: number;
  joined_7d?: number; active_7d: number; messages_30d: number; invites_used: number;
  upcoming_events?: number; collected: number; currency: string;
};
type Numbers = {
  generated_at: string;
  totals: Record<string, number>;
  weekly: Week[];
  invites: { created: number; live: number; used: number; joined_via_invite: number };
  installs: { prompt_shown: number; installed: number; opened_installed: number; notifications_on: number; by_os: Record<string, number> };
  money: Array<{ currency: string; confirmed: number | null; payments: number; awaiting: number }>;
  sets_detail: SetRow[];
};

const n = (v: number | null | undefined) => new Intl.NumberFormat("en-GB").format(Number(v ?? 0));
const money = (v: number | null | undefined, cur: string) => {
  try {
    return new Intl.NumberFormat("en-GB", { style: "currency", currency: cur, maximumFractionDigits: 0 }).format(Number(v ?? 0));
  } catch {
    return `${cur} ${n(v)}`;
  }
};
const weekLabel = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const pct = (part: number, whole: number) => (whole > 0 ? `${Math.round((part / whole) * 100)}%` : "–");

/**
 * Counts and totals for SetHub admins: growth, activity, sets, invites, installs
 * and money. No message text, names of payers or individual payments.
 */
export default async function PlatformNumbersPage() {
  const supabase = await createClient();
  const { data: isAdmin } = await supabase.rpc("am_platform_admin");
  if (!isAdmin) notFound();

  const { data, error } = await supabase.rpc("platform_numbers");
  const d = (error ? null : data) as Numbers | null;

  return (
    <div className="mx-auto min-h-dvh max-w-[64rem] px-4 py-6 sm:px-5 sm:py-8">
      <div className="flex items-center justify-between gap-3">
        <Logo href="/app" />
        <Link href="/platform" className="btn btn-quiet btn-sm">← SetHub admin</Link>
      </div>

      <div className="mt-6 sm:mt-8">
        <h1 className="t-h1">Numbers</h1>
        <p className="mt-1 text-sm text-[var(--color-muted)]">
          How SetHub is growing and being used. Counts and totals only. Website visits are in Vercel → Analytics.
        </p>
      </div>

      {!d ? (
        <div className="card-flat mt-6 p-5 text-sm">
          The numbers aren&apos;t available yet. The database function <code>platform_numbers</code> needs to be added.
        </div>
      ) : (
        <Body d={d} />
      )}
    </div>
  );
}

function Body({ d }: { d: Numbers }) {
  const t = d.totals;
  const thisWeek = d.weekly[d.weekly.length - 1];
  const lastWeek = d.weekly[d.weekly.length - 2];

  return (
    <>
      <p className="mt-3 text-xs text-[var(--color-subtle)]">
        Updated {new Date(d.generated_at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}. Reload for the latest.
      </p>

      <Section title="People">
        <Tiles>
          <Tile label="Accounts" value={n(t.accounts)} note={`${n(t.onboarded)} finished setting up`} />
          <Tile label="New this week" value={n(t.new_7d)} note={`${n(t.new_30d)} in the last 30 days`} />
          <Tile label="Active this week" value={n(t.active_7d)} note={`${pct(t.active_7d, t.accounts)} of accounts`} />
          <Tile label="Active today" value={n(t.active_1d)} note={`${n(t.active_30d)} in the last 30 days`} />
        </Tiles>
      </Section>

      <Section title="Sets">
        <Tiles>
          <Tile label="Sets" value={n(t.sets)} note={`${n(t.verified_sets)} verified · ${n(t.schools_with_sets)} schools`} />
          <Tile label="Members" value={n(t.members)} note={`${n(t.members_in_2plus_sets)} in more than one set`} />
          <Tile label="Waiting for approval" value={n(t.pending_members)} note="Across all sets" />
          <Tile label="Messages this week" value={n(t.messages_7d)} note="Channels and direct messages" />
        </Tiles>
      </Section>

      <Section title="Each week" note="The last 12 weeks, Monday to Sunday.">
        <div className="grid gap-3 md:grid-cols-3">
          <WeekBars title="Sign-ups" weeks={d.weekly} pick={(w) => w.signups} now={thisWeek?.signups} before={lastWeek?.signups} />
          <WeekBars title="Joined a set" weeks={d.weekly} pick={(w) => w.joins} now={thisWeek?.joins} before={lastWeek?.joins} />
          <WeekBars title="Messages" weeks={d.weekly} pick={(w) => w.messages} now={thisWeek?.messages} before={lastWeek?.messages} />
        </div>
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer text-[var(--color-muted)]">Show as a table</summary>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full min-w-[32rem] text-left text-sm">
              <thead className="text-xs text-[var(--color-subtle)]">
                <tr>
                  <th className="py-1.5 pr-3 font-medium">Week of</th>
                  <th className="py-1.5 pr-3 text-right font-medium">Sign-ups</th>
                  <th className="py-1.5 pr-3 text-right font-medium">Joined a set</th>
                  <th className="py-1.5 pr-3 text-right font-medium">Messages</th>
                  <th className="py-1.5 text-right font-medium">People posting</th>
                </tr>
              </thead>
              <tbody>
                {[...d.weekly].reverse().map((w) => (
                  <tr key={w.week} className="border-t border-[var(--color-line)]">
                    <td className="py-1.5 pr-3">{weekLabel(w.week)}</td>
                    <td className="py-1.5 pr-3 text-right tabular-nums">{n(w.signups)}</td>
                    <td className="py-1.5 pr-3 text-right tabular-nums">{n(w.joins)}</td>
                    <td className="py-1.5 pr-3 text-right tabular-nums">{n(w.messages)}</td>
                    <td className="py-1.5 text-right tabular-nums">{n(w.posters)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </Section>

      <Section title="Sets, one by one" note="Biggest first. Active means signed in during the last 7 days.">
        <div className="card-flat overflow-x-auto">
          <table className="w-full min-w-[44rem] text-left text-sm">
            <thead className="text-xs text-[var(--color-subtle)]">
              <tr>
                <th className="px-4 py-2.5 font-medium">Set</th>
                <th className="px-3 py-2.5 text-right font-medium">Members</th>
                <th className="px-3 py-2.5 text-right font-medium">Active</th>
                <th className="px-3 py-2.5 text-right font-medium">New this week</th>
                <th className="px-3 py-2.5 text-right font-medium">Invite joins</th>
                <th className="px-3 py-2.5 text-right font-medium">Messages, 30 days</th>
                <th className="px-4 py-2.5 text-right font-medium">Collected</th>
              </tr>
            </thead>
            <tbody>
              {d.sets_detail.map((s, i) => (
                <tr key={s.id ?? i} className="border-t border-[var(--color-line)]">
                  <td className="px-4 py-2.5">
                    <span className="font-semibold">{s.school}</span>
                    {s.name ? <span className="text-[var(--color-muted)]"> · {s.name}</span> : null}
                    {s.verified ? <span className="ml-2 text-xs text-[var(--color-brand-dark)]">Verified</span> : null}
                    {s.pending ? <span className="ml-2 text-xs text-[var(--color-subtle)]">{n(s.pending)} waiting</span> : null}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{n(s.members)}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{n(s.active_7d)} <span className="text-xs text-[var(--color-subtle)]">{pct(s.active_7d, s.members)}</span></td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{n(s.joined_7d)}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{n(s.invites_used)}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{n(s.messages_30d)}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{money(s.collected, s.currency)}</td>
                </tr>
              ))}
              {d.sets_detail.length === 0 ? (
                <tr><td colSpan={7} className="px-4 py-4 text-[var(--color-muted)]">No sets yet.</td></tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </Section>

      <div className="grid gap-x-6 md:grid-cols-3">
        <Section title="Invites">
          <List rows={[
            ["Invite links made", n(d.invites.created)],
            ["Still working", n(d.invites.live)],
            ["Times used", n(d.invites.used)],
            ["Members who joined by invite", `${n(d.invites.joined_via_invite)} (${pct(d.invites.joined_via_invite, t.members)})`],
          ]} />
        </Section>
        <Section title="App installs" note="People, not devices.">
          <List rows={[
            ["Saw the install prompt", n(d.installs.prompt_shown)],
            ["Installed", n(d.installs.installed)],
            ["Opened the installed app", n(d.installs.opened_installed)],
            ["Turned on notifications", n(d.installs.notifications_on)],
            ...Object.entries(d.installs.by_os ?? {}).map(([os, v]) => [`Using the app on ${osName(os)}`, n(v)] as [string, string]),
          ]} />
        </Section>
        <Section title="Money" note="Confirmed payments across all sets.">
          {d.money.length === 0 ? (
            <p className="text-sm text-[var(--color-muted)]">No payments yet.</p>
          ) : (
            <List rows={d.money.flatMap((m) => [
              [`Collected (${m.currency})`, money(m.confirmed, m.currency)],
              [`Payments (${m.currency})`, `${n(m.payments)}${m.awaiting ? ` · ${n(m.awaiting)} waiting` : ""}`],
            ] as Array<[string, string]>)} />
          )}
        </Section>
      </div>

      <Section title="Events">
        <List rows={[
          ["Upcoming events", n(t.upcoming_events)],
          ["People going", n(t.rsvps_going)],
        ]} />
      </Section>
    </>
  );
}

function osName(os: string) {
  const map: Record<string, string> = { ios: "iPhone or iPad", android: "Android", mac: "Mac", windows: "Windows", linux: "Linux", other: "other devices" };
  return map[os] ?? os;
}

function Section({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <section className="mt-8" aria-label={title}>
      <h2 className="t-h3">{title}</h2>
      {note ? <p className="mt-0.5 text-sm text-[var(--color-muted)]">{note}</p> : null}
      <div className="mt-3">{children}</div>
    </section>
  );
}

function Tiles({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">{children}</div>;
}

function Tile({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="card-flat p-4">
      <p className="text-[0.72rem] font-semibold uppercase tracking-[0.08em] text-[var(--color-subtle)]">{label}</p>
      <p className="mt-1 font-display text-[1.75rem] font-semibold leading-tight tabular-nums">{value}</p>
      {note ? <p className="mt-0.5 text-xs text-[var(--color-muted)]">{note}</p> : null}
    </div>
  );
}

function List({ rows }: { rows: Array<[string, string]> }) {
  return (
    <dl className="card-flat divide-y divide-[var(--color-line)] text-sm">
      {rows.map(([k, v]) => (
        <div key={k} className="flex items-center justify-between gap-3 px-4 py-2.5">
          <dt className="text-[var(--color-muted)]">{k}</dt>
          <dd className="font-semibold tabular-nums">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** One series, one hue: weekly bars with a hover title on each bar. */
function WeekBars({ title, weeks, pick, now, before }: {
  title: string; weeks: Week[]; pick: (w: Week) => number; now?: number; before?: number;
}) {
  const values = weeks.map(pick);
  const max = Math.max(1, ...values);
  const H = 72;
  const change = now !== undefined && before !== undefined ? now - before : null;
  return (
    <figure className="card-flat p-4">
      <figcaption className="flex items-baseline justify-between gap-2">
        <span className="text-sm font-semibold">{title}</span>
        <span className="text-xs text-[var(--color-subtle)]">
          This week <span className="font-semibold text-[var(--color-ink)]">{n(now)}</span>
          {change !== null ? ` · ${change >= 0 ? "+" : "−"}${n(Math.abs(change))} on last week` : ""}
        </span>
      </figcaption>
      <div className="mt-3 flex items-end gap-[2px]" style={{ height: H }} role="img" aria-label={`${title} per week: ${values.join(", ")}`}>
        {weeks.map((w, i) => {
          const v = values[i];
          const h = v === 0 ? 1 : Math.max(3, Math.round((v / max) * H));
          return (
            <div key={w.week} className="group relative flex h-full flex-1 items-end" title={`Week of ${weekLabel(w.week)}: ${n(v)}`}>
              <div
                className="w-full rounded-t-[4px]"
                style={{ height: h, background: v === 0 ? "var(--color-line)" : "var(--color-brand)" }}
              />
            </div>
          );
        })}
      </div>
      <div className="mt-1.5 flex justify-between text-[0.68rem] text-[var(--color-subtle)]">
        <span>{weekLabel(weeks[0]?.week ?? "")}</span>
        <span>{weekLabel(weeks[weeks.length - 1]?.week ?? "")}</span>
      </div>
    </figure>
  );
}
