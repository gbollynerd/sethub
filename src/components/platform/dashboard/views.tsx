import Link from "next/link";
import type { ReactNode } from "react";
import { BarList, type BarRow } from "@/components/charts/bar-list";
import { formatValue } from "@/components/charts/chart-format";
import { Kpi } from "@/components/charts/kpi";
import { TrendChart } from "@/components/charts/trend-chart";
import { RANGES, type Analytics, type Currency, type Point, type RangeKey } from "@/lib/platform-analytics";
import { titleCase } from "@/lib/format";

const n = (v: number | null | undefined) => formatValue(Number(v ?? 0));
const share = (part: number, whole: number) => (whole > 0 ? (part / whole) * 100 : 0);
const of = (part: number, whole: number) => `${n(part)} of ${n(whole)}`;

const SCHOOL_TYPE: Record<string, string> = {
  secondary_school: "Secondary schools", primary_school: "Primary schools", university: "Universities", polytechnic: "Polytechnics",
  technical_school: "Technical schools", college_of_education: "Colleges of education", vocational: "Vocational institutions", seminary: "Seminaries", other: "Other",
};
const FEATURE: Record<string, string> = {
  messages: "Channel messages", direct_messages: "Direct messages", cards: "Greeting cards", reactions: "Reactions", rsvps: "Event replies", poll_votes: "Poll votes",
  quiz_plays: "Quiz plays", election_votes: "Election votes", payments: "Payments recorded", announcements: "Announcements", events: "Events created", documents: "Documents added", photos: "Photos added",
};
const SHORT_MONTH: Intl.DateTimeFormatOptions = { month: "short", timeZone: "UTC" };

/** Axis and read-out labels for each day, week or month. */
function labels(series: Point[], unit: Analytics["unit"]) {
  return series.map((p, i) => {
    // The latest day, week or month isn't over yet.
    const soFar = i === series.length - 1 ? " (so far)" : "";
    const d = new Date(`${p.at}T00:00:00Z`);
    const day = d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
    if (unit === "month") return { short: d.toLocaleDateString("en-GB", SHORT_MONTH), full: d.toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }) + soFar };
    if (unit === "week") return { short: day, full: `Week of ${day}${soFar}` };
    return { short: day, full: d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }) + soFar };
  });
}

export type ViewProps = { d: Analytics; range: RangeKey; may: { sets: boolean; schools: boolean; people: boolean } };

function kit({ d, range }: ViewProps) {
  const text = RANGES.find((r) => r.key === range)!.before;
  return {
    pts: labels(d.series, d.unit),
    pick: (k: keyof Point) => d.series.map((p) => Number(p[k])),
    change: (k: string) => ({ now: d.period[k]?.now ?? 0, before: d.period[k]?.before ?? 0, text }),
    total: (k: string) => <><strong className="font-semibold text-[var(--color-ink)]">{n(d.period[k]?.now)}</strong> in total</>,
  };
}

const Grid = ({ children, cols = 2 }: { children: ReactNode; cols?: 2 | 3 | 4 }) => (
  <div className={`mt-4 grid gap-4 ${cols === 4 ? "grid-cols-2 xl:grid-cols-4" : cols === 3 ? "md:grid-cols-2 xl:grid-cols-3" : "lg:grid-cols-2"}`}>{children}</div>
);

export function Overview(p: ViewProps & { topSets: ReactNode }) {
  const { d, may } = p;
  const k = kit(p);
  const t = d.totals;
  const naira = d.money.currencies[0];
  const queue: Array<[string, number, string, boolean]> = [
    ["Verification requests", d.waiting.verify, "/platform/sets?show=verify", may.sets],
    ["School suggestions", d.waiting.schools, "/platform/sets?show=schools", may.schools],
    ["Reports and claims", d.waiting.reports, "/platform/sets?show=reports", may.sets],
    ["Deletion requests", d.waiting.deletions, "/platform/sets?show=deletions", may.sets],
  ];
  return (
    <>
      <Grid cols={4}>
        <Kpi label="Accounts" value={n(t.accounts)} change={k.change("signups")} trend={k.pick("accounts")} note={<><strong className="font-semibold text-[var(--color-ink)]">{n(d.period.signups?.now)}</strong> signed up in this period</>} />
        <Kpi label="Active in the last 7 days" value={n(t.active_7d)} note={`${Math.round(share(t.active_7d, t.accounts))}% of accounts · ${n(t.active_1d)} in the last 24 hours`} />
        <Kpi label="Set members" value={n(t.members)} change={k.change("joins")} trend={k.pick("members")} note={<><strong className="font-semibold text-[var(--color-ink)]">{n(d.period.joins?.now)}</strong> joined in this period</>} />
        <Kpi label="Sets" value={n(t.sets)} note={`${n(t.verified_sets)} verified · ${of(t.schools_with_sets, t.schools)} schools have one`} trend={k.pick("sets")} />
      </Grid>
      <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <TrendChart title="Growth" note="Total accounts, and total memberships across all sets" points={k.pts} unit={d.unit} height={280}
          series={[{ name: "Accounts", values: k.pick("accounts") }, { name: "Set members", values: k.pick("members") }]} />
        <section className="card-flat p-4 sm:p-5" aria-labelledby="needs-you">
          <h3 id="needs-you" className="font-display text-[0.98rem] font-semibold">Needs attention</h3>
          <ul className="mt-2 divide-y divide-[var(--color-line)] text-sm">
            {queue.map(([label, count, href, ok]) => {
              const row = <><span>{label}</span><span className={`tabular rounded-full px-2.5 py-0.5 text-sm font-semibold ${count ? "bg-[var(--color-critical-soft)] text-[var(--color-critical-ink)]" : "text-[var(--color-muted)]"}`}>{n(count)}</span></>;
              const cls = "flex min-h-12 items-center justify-between gap-3 py-2";
              return <li key={label}>{ok ? <Link href={href} className={`${cls} hover:underline`}>{row}</Link> : <div className={cls}>{row}</div>}</li>;
            })}
            <li className="flex min-h-12 items-center justify-between gap-3 py-2"><span>People waiting to join a set</span><span className="tabular px-2.5 font-semibold text-[var(--color-muted)]">{n(t.pending_members)}</span></li>
            <li className="flex min-h-12 items-center justify-between gap-3 py-2"><span>Accounts not in any set</span><span className="tabular px-2.5 font-semibold text-[var(--color-muted)]">{n(t.no_set)}</span></li>
          </ul>
        </section>
      </div>
      <Grid>
        <TrendChart title="New sign-ups" points={k.pts} unit={d.unit} kind="bar" series={[{ name: "sign-ups", values: k.pick("signups") }]} summary={k.total("signups")} />
        <TrendChart title="People taking part" note="Posted, voted, replied, played, paid or sent a card" points={k.pts} unit={d.unit} series={[{ name: "people", values: k.pick("people") }]} summary={k.total("people")} />
      </Grid>
      <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <Features d={d} per={6} />
        {p.topSets}
      </div>
      {naira ? <Grid><MoneyChart c={naira} pts={k.pts} unit={d.unit} /><DuesCard c={naira} /></Grid> : null}
    </>
  );
}

const Features = ({ d, per = 8 }: { d: Analytics; per?: number }) => (
  <BarList title="What people do most" note="Number of times, in this period" per={per} rows={d.usage.features.filter((f) => f.n > 0).map((f) => ({ label: FEATURE[f.k] ?? titleCase(f.k), value: f.n, note: `${n(f.p)} ${f.p === 1 ? "person" : "people"}` }))} empty="No activity in this period yet." />
);

export function Users(p: ViewProps) {
  const { d } = p;
  const k = kit(p), t = d.totals, all = t.accounts;
  const [signed, setup, joined, photo, did] = d.people.steps;
  const step = (label: string, v: number): BarRow => ({ label, value: share(v, signed), note: of(v, signed) });
  const pr = d.people.profile;
  const la = d.people.last_active;
  const AGE: Array<[string, string]> = [["u25", "Under 25"], ["25", "25 to 34"], ["35", "35 to 44"], ["45", "45 to 54"], ["55", "55 and over"], ["unknown", "Not given"]];
  const place = (list: Array<{ k: string; n: number }>) => list.filter((x) => x.k).map((x) => ({ label: x.k, value: x.n }));
  const missing = d.people.states.find((s) => !s.k)?.n ?? 0;
  return (
    <>
      <Grid cols={4}>
        <Kpi label="Accounts" value={n(all)} change={k.change("signups")} trend={k.pick("accounts")} note={<><strong className="font-semibold text-[var(--color-ink)]">{n(d.period.signups?.now)}</strong> signed up in this period</>} />
        <Kpi label="Active today" value={n(t.active_1d)} note={`${Math.round(share(t.active_1d, all))}% of accounts`} />
        <Kpi label="Active in 30 days" value={n(t.active_30d)} note={`${Math.round(share(t.active_30d, all))}% of accounts`} />
        <Kpi label="In more than one set" value={n(t.multi_set)} note={`${n(t.no_set)} not in any set yet`} />
      </Grid>
      <Grid>
        <TrendChart title="New sign-ups" points={k.pts} unit={d.unit} kind="bar" series={[{ name: "sign-ups", values: k.pick("signups") }]} summary={k.total("signups")} />
        <TrendChart title="Total accounts" points={k.pts} unit={d.unit} series={[{ name: "accounts", values: k.pick("accounts") }]} />
      </Grid>
      <Grid cols={3}>
        <BarList title="Getting started" note="How far people get after signing up" format="percent" rows={[step("Signed up", signed), step("Saved their account details", setup), step("Joined a set", joined), step("Joined and added a photo", photo), step("Took part at least once", did)]} />
        <BarList title="Last here" note="Signed in or had SetHub open" rows={[
          { label: "In the last 24 hours", value: la.today }, { label: "2 to 7 days ago", value: la.week }, { label: "8 to 30 days ago", value: la.month }, { label: "More than 30 days ago", value: la.older }, { label: "Never signed in", value: la.never }]} />
        <BarList title="Profile details filled in" note="Share of all accounts" format="percent" rows={([["Photo", pr.photo], ["Phone number", pr.phone], ["WhatsApp", pr.whatsapp], ["Birthday", pr.birthday], ["Work", pr.work], ["City", pr.city], ["Bio", pr.bio], ["Social or website link", pr.social]] as Array<[string, number]>)
          .map(([label, v]) => ({ label, value: share(v, all), note: of(v, all) })).sort((a, b) => b.value - a.value)} />
        <BarList title="Countries" rows={place(d.people.countries)} />
        <BarList title="States in Nigeria" note={missing ? `${n(missing)} haven't given a state` : undefined} rows={place(d.people.states)} empty="Nobody has given a state yet." />
        <BarList title="Age" rows={AGE.map(([key, label]) => ({ label, value: d.people.ages[key] ?? 0 }))} />
        <BarList title="Work" rows={Object.entries(d.people.work).map(([key, v]) => ({ label: key === "unknown" ? "Not given" : titleCase(key).replace(/ (\w)/g, (m) => m.toLowerCase()), value: v })).sort((a, b) => b.value - a.value)} />
        <BarList title="How people sign in" note="Some use more than one way" rows={Object.entries(d.people.sign_in).map(([key, v]) => ({ label: key === "email" ? "Email and password" : titleCase(key), value: v })).sort((a, b) => b.value - a.value)} />
      </Grid>
    </>
  );
}

export function Sets(p: ViewProps & { table: ReactNode }) {
  const { d } = p;
  const k = kit(p), t = d.totals, s = d.sets;
  const STATUS: Record<string, string> = { verified: "Verified", pending: "Waiting or not asked", unverified: "Not verified", rejected: "Declined" };
  const JOIN: Record<string, string> = { open: "Anyone can join", request: "An admin approves", invite_only: "Invite link only", closed: "Closed" };
  const SIZE: Array<[string, string]> = [["s0", "Up to 5 members"], ["s1", "6 to 20"], ["s2", "21 to 50"], ["s3", "51 to 100"], ["s4", "More than 100"]];
  const named = (o: Record<string, number>, m: Record<string, string>) => Object.entries(o).map(([key, v]) => ({ label: m[key] ?? titleCase(key), value: v })).sort((a, b) => b.value - a.value);
  return (
    <>
      <Grid cols={4}>
        <Kpi label="Sets" value={n(t.sets)} change={k.change("new_sets")} trend={k.pick("sets")} note={<><strong className="font-semibold text-[var(--color-ink)]">{n(d.period.new_sets?.now)}</strong> created in this period</>} />
        <Kpi label="Verified" value={n(t.verified_sets)} note={`${Math.round(share(t.verified_sets, t.sets))}% of sets`} />
        <Kpi label="Average members" value={n(t.sets ? t.members / t.sets : 0)} note={`${n(t.members)} memberships in all`} />
        <Kpi label="Waiting to join" value={n(t.pending_members)} note="Across all sets" />
      </Grid>
      <Grid>
        <TrendChart title="People joining sets" points={k.pts} unit={d.unit} kind="bar" series={[{ name: "joined", values: k.pick("joins") }]} summary={k.total("joins")} />
        <TrendChart title="Total sets" points={k.pts} unit={d.unit} series={[{ name: "sets", values: k.pick("sets") }]} />
      </Grid>
      {p.table}
      <Grid cols={3}>
        <BarList title="Verification" rows={named(s.status, STATUS)} />
        <BarList title="Size" rows={SIZE.map(([key, label]) => ({ label, value: s.size[key] ?? 0 }))} />
        <BarList title="How people can join" rows={named(s.joining, JOIN)} />
        <BarList title="Graduation decade" note="Number of sets" rows={s.decades.map((x) => ({ label: `${x.k}s`, value: x.n, note: `${n(x.m)} members` }))} />
        <BarList title="How members arrived" rows={[{ label: "Through an invite link", value: s.how_joined.invite }, { label: "Search, or added directly", value: s.how_joined.other }]} />
        <BarList title="Invite links" rows={[{ label: "Made", value: s.invites.created }, { label: "Still working", value: s.invites.live }, { label: "Times used", value: s.invites.used }]} />
      </Grid>
    </>
  );
}

export function Schools({ d, table }: ViewProps & { table: ReactNode }) {
  const t = d.totals, s = d.schools, x = s.details;
  return (
    <>
      <Grid cols={4}>
        <Kpi label="Schools in the directory" value={n(t.schools)} note={t.schools_hidden ? `${n(t.schools_hidden)} more hidden` : "None hidden"} />
        <Kpi label="With at least one set" value={n(t.schools_with_sets)} note={`${Math.round(share(t.schools_with_sets, t.schools))}% of schools`} />
        <Kpi label="Without a crest" value={n(x.all - x.crest)} note={`${n(x.crest)} have one`} />
        <Kpi label="Suggestions waiting" value={n(s.suggestions.waiting)} note={`${n(s.suggestions.added)} added · ${n(s.suggestions.declined)} declined`} />
      </Grid>
      {table}
      <Grid cols={3}>
        <BarList title="Types" note="Number of schools" rows={s.types.map((r) => ({ label: SCHOOL_TYPE[r.k] ?? titleCase(r.k), value: r.n, note: `${n(r.w)} with sets` }))} />
        <BarList title="States" note="Number of schools" rows={s.states.map((r) => ({ label: r.k || "Not given", value: r.n }))} />
        <BarList title="Details on file" note="Share of schools that have each one" format="percent" per={9} rows={([["Town or city", x.city], ["Departments", x.departments], ["Hostels", x.hostels], ["Houses", x.houses], ["Crest", x.crest], ["Motto", x.motto], ["Year founded", x.founded], ["Website", x.website]] as Array<[string, number]>)
          .map(([label, v]) => ({ label, value: share(v, x.all), note: of(v, x.all) })).sort((a, b) => b.value - a.value)} />
      </Grid>
    </>
  );
}

export function Usage(p: ViewProps) {
  const { d } = p;
  const k = kit(p), u = d.usage;
  const CONTENT: Array<[string, string]> = [["channels", "Channels"], ["groups", "Groups and committees"], ["events", "Events"], ["announcements", "Announcements"], ["polls", "Polls"], ["quizzes", "Quizzes"], ["elections", "Elections"], ["documents", "Documents"], ["photos", "Photos and videos"], ["projects", "School projects"]];
  const hour = (h: number) => `${h % 12 || 12}${h < 12 ? "am" : "pm"}`;
  const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  return (
    <>
      <Grid cols={4}>
        <Kpi label="Things done" value={n(d.period.actions?.now)} change={k.change("actions")} trend={k.pick("actions")} />
        <Kpi label="People taking part" value={n(d.period.people?.now)} change={k.change("people")} note={`${Math.round(share(d.period.people?.now ?? 0, d.totals.accounts))}% of accounts`} />
        <Kpi label="Messages" value={n(d.period.messages?.now)} change={k.change("messages")} trend={k.pick("messages")} note="Channels and direct messages" />
        <Kpi label="Upcoming events" value={n(d.totals.upcoming_events)} note={`${n(d.totals.businesses)} businesses listed`} />
      </Grid>
      <Grid>
        <TrendChart title="Things done" note="Messages, cards, reactions, votes, quiz plays, event replies and more" points={k.pts} unit={d.unit} kind="bar" series={[{ name: "actions", values: k.pick("actions") }]} summary={k.total("actions")} />
        <TrendChart title="People taking part" points={k.pts} unit={d.unit} series={[{ name: "people", values: k.pick("people") }]} summary={k.total("people")} />
        <TrendChart title="Busiest hours" note="Lagos time" points={u.hours.map((_, h) => ({ short: hour(h), full: `${hour(h)} to ${hour((h + 1) % 24)}` }))} unit="hour" kind="bar" series={[{ name: "actions", values: u.hours }]} />
        <TrendChart title="Busiest days" note="Lagos time" points={days.map((x) => ({ short: x.slice(0, 3), full: x }))} unit="day" kind="bar" series={[{ name: "actions", values: u.weekdays }]} />
      </Grid>
      <Grid>
        <Features d={d} per={13} />
        <BarList title="What's on SetHub" note="Everything made so far, in all sets" per={10} rows={CONTENT.map(([key, label]) => ({ label, value: u.content[key] ?? 0 })).sort((a, b) => b.value - a.value)} />
      </Grid>
    </>
  );
}

const MoneyChart = ({ c, pts, unit }: { c: Currency; pts: Array<{ short: string; full: string }>; unit: Analytics["unit"] }) => (
  <TrendChart title={`Payments confirmed (${c.currency})`} points={pts} unit={unit} kind="bar" format={`money:${c.currency}`} series={[{ name: "confirmed", values: c.series.map(Number) }]}
    summary={<><strong className="font-semibold text-[var(--color-ink)]">{formatValue(Number(c.now), `money:${c.currency}`)}</strong> in total</>} />
);

function DuesCard({ c }: { c: Currency }) {
  const m = (v: number) => formatValue(Number(v), `money:${c.currency}`);
  const pct = share(Number(c.paid), Number(c.due));
  return (
    <section className="card-flat flex flex-col p-4 sm:p-5" aria-label={`Dues in ${c.currency}`}>
      <h3 className="font-display text-[0.98rem] font-semibold">Dues collected ({c.currency})</h3>
      <p className="text-xs text-[var(--color-muted)]">All dues and levies, all time</p>
      <p className="mt-4 font-display text-[2rem] font-semibold leading-none">{Math.round(pct)}%</p>
      <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-[var(--color-brand-soft)]" role="img" aria-label={`${Math.round(pct)}% of dues collected`}>
        <div className="h-full rounded-full bg-[var(--color-brand)]" style={{ width: `${Math.min(100, pct)}%` }} />
      </div>
      <dl className="mt-4 divide-y divide-[var(--color-line)] text-sm">
        {([["Expected", m(c.due)], ["Paid", m(c.paid)], ["Still owed", m(Number(c.due) - Number(c.paid))], ["Payments waiting to be confirmed", n(c.waiting)]] as Array<[string, string]>).map(([a, b]) => (
          <div key={a} className="flex justify-between gap-3 py-2"><dt className="text-[var(--color-muted)]">{a}</dt><dd className="font-semibold tabular">{b}</dd></div>
        ))}
      </dl>
    </section>
  );
}

export function Money(p: ViewProps) {
  const k = kit(p);
  if (!p.d.money.currencies.length) return <p className="card-flat mt-4 p-8 text-center text-sm text-[var(--color-muted)]">No dues or payments yet.</p>;
  return p.d.money.currencies.map((c) => {
    const m = (v: number) => formatValue(Number(v), `money:${c.currency}`);
    return (
      <section key={c.currency} aria-label={`Money in ${c.currency}`}>
        <Grid cols={4}>
          <Kpi label={`Confirmed, all time (${c.currency})`} value={m(c.total)} note={`${n(c.payments)} payments`} />
          <Kpi label="Confirmed in this period" value={m(c.now)} note={`${m(c.before)} in the period before`} trend={c.series.map(Number)} />
          <Kpi label="Still owed in dues" value={m(Number(c.due) - Number(c.paid))} note={`of ${m(c.due)} expected`} />
          <Kpi label="Waiting to be confirmed" value={n(c.waiting)} note="Payments a treasurer hasn't checked" />
        </Grid>
        <div className="mt-4"><MoneyChart c={c} pts={k.pts} unit={p.d.unit} /></div>
        <Grid><DuesCard c={c} /><BarList title="How people pay" note="Confirmed amounts, all time" format={`money:${c.currency}`} rows={c.methods.map((x) => ({ label: titleCase(x.k), value: Number(x.n) }))} empty="No confirmed payments yet." /></Grid>
      </section>
    );
  });
}

export function AppSystem(p: ViewProps) {
  const { d } = p;
  const k = kit(p), a = d.app, i = a.installs, t = d.totals;
  const DEVICE: Record<string, string> = { ios: "iPhone or iPad", android: "Android", mac: "Mac", windows: "Windows", linux: "Linux", other: "Other" };
  const BUCKET: Record<string, string> = { avatars: "Profile photos", branding: "Logos and crests", albums: "Albums", documents: "Documents", receipts: "Payment receipts" };
  const byCount = (o: Record<string, number>, m: Record<string, string> = {}) => Object.entries(o).map(([key, v]) => ({ label: m[key] ?? titleCase(key), value: v })).sort((x, y) => y.value - x.value);
  const bytes = a.storage.reduce((s, x) => s + Number(x.bytes), 0);
  return (
    <>
      <Grid cols={4}>
        <Kpi label="Installed the app" value={n(i.installed)} note={`${Math.round(share(i.installed, t.accounts))}% of accounts`} />
        <Kpi label="Push notifications on" value={n(a.push_people)} note={`${Math.round(share(a.push_people, t.accounts))}% of accounts`} />
        <Kpi label="Notifications read" value={formatValue(share(a.notifications.read, a.notifications.sent), "percent")} note={`${of(a.notifications.read, a.notifications.sent)} sent in this period`} />
        <Kpi label="Files stored" value={formatValue(bytes, "bytes")} note={`Database ${formatValue(Number(a.database_bytes), "bytes")}`} />
      </Grid>
      <Grid>
        <TrendChart title="Notifications sent" points={k.pts} unit={d.unit} kind="bar" series={[{ name: "sent", values: k.pick("notified") }]} />
        <BarList title="Installing the app" note="People, not devices" rows={[{ label: "Saw the install prompt", value: i.prompt_shown }, { label: "Opened the instructions", value: i.prompt_opened }, { label: "Installed it", value: i.installed }, { label: "Opened the installed app", value: i.opened }]} />
      </Grid>
      <Grid cols={3}>
        <BarList title="Devices" note="People who were shown the app prompt" rows={byCount(a.devices, DEVICE)} />
        <BarList title="Browsers" note="People who were shown the app prompt" rows={byCount(a.browsers, { samsung: "Samsung Internet" })} />
        <BarList title="Storage" format="bytes" rows={a.storage.map((x) => ({ label: BUCKET[x.k] ?? titleCase(x.k), value: Number(x.bytes), note: `${n(x.files)} files` }))} />
      </Grid>
    </>
  );
}
