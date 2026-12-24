import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getWorkspace, viewerHref } from "@/lib/workspace";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui";
import { Icon } from "@/components/icons";
import { formatDate, formatTime, relativeTime, whiteTextFill } from "@/lib/format";
import { LAYERS, layerLabel, readLayerPrefs } from "@/lib/calendar-layers";
import { readSettings } from "@/lib/set-settings";
import { LayerPicker } from "@/components/calendar/layer-picker";

export const metadata = { title: "Calendar" };
export const dynamic = "force-dynamic";

const TZ = "Africa/Lagos";
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** y / m (0-based) / d of an instant, in Lagos time. */
function lagosYMD(d: Date) {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d).split("-");
  return { y: Number(p[0]), m: Number(p[1]) - 1, d: Number(p[2]) };
}

interface Item {
  key: string;
  layer: string;
  title: string;
  day: number;
  starts_at: string | null; // null = all-day item (birthday, celebration)
  href: string | null;
  icon: string;
  color: string;
}

export default async function CalendarPage({
  params,
  searchParams,
}: {
  params: Promise<{ setId: string }>;
  searchParams: Promise<{ month?: string }>;
}) {
  const { setId } = await params;
  const sp = await searchParams;
  const ws = await getWorkspace(setId);
  const supabase = await createClient();

  const now = lagosYMD(new Date());
  const [year, month] = sp.month && /^\d{4}-\d{2}$/.test(sp.month)
    ? [Number(sp.month.slice(0, 4)), Number(sp.month.slice(5, 7)) - 1]
    : [now.y, now.m];
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  // Query a little wider than the month in UTC, then bucket by Lagos date.
  const from = new Date(Date.UTC(year, month, 1) - 864e5).toISOString();
  const to = new Date(Date.UTC(year, month + 1, 1) + 864e5).toISOString();

  const [{ data: entries }, { data: nextUp }, { data: me }, { data: setRow }, { data: bdays }] = await Promise.all([
    supabase
      .from("calendar_entries")
      .select("id, source_type, source_id, title, subtitle, starts_at, all_day, icon, href")
      .eq("set_id", setId)
      .gte("starts_at", from)
      .lt("starts_at", to)
      .order("starts_at"),
    supabase
      .from("calendar_entries")
      .select("id, source_type, title, starts_at, all_day, icon, href")
      .eq("set_id", setId)
      .gte("starts_at", new Date().toISOString())
      .order("starts_at")
      .limit(12),
    supabase.from("set_memberships").select("calendar_prefs").eq("id", ws.membershipId).maybeSingle(),
    supabase.from("sets").select("settings").eq("id", setId).maybeSingle(),
    supabase.rpc("set_birthdays", { p_set: setId, p_days: 366 }),
  ]);

  const prefs = readLayerPrefs(me?.calendar_prefs);
  const on = (k: string) => prefs[k]?.on !== false;
  const colorOf = (k: string) => prefs[k]?.color ?? "var(--color-brand)";
  const settings = readSettings(setRow?.settings);

  const items: Item[] = [];
  for (const e of entries ?? []) {
    const layer = e.source_type as string;
    if (!on(layer)) continue;
    const ymd = lagosYMD(new Date(e.starts_at as string));
    if (ymd.y !== year || ymd.m !== month) continue;
    items.push({
      key: `${layer}-${e.source_id}`,
      layer,
      title: e.title as string,
      day: ymd.d,
      starts_at: e.all_day ? null : (e.starts_at as string),
      href: viewerHref(ws, e.href as string | null),
      icon: (e.icon as string | null) ?? "calendar",
      color: colorOf(layer),
    });
  }
  if (on("birthday")) {
    for (const b of (bdays ?? []) as Array<{ membership_id: string; name: string; birth_month: number; birth_day: number }>) {
      if (b.birth_month - 1 !== month) continue;
      const day = b.birth_month === 2 && b.birth_day === 29 && daysInMonth === 28 ? 28 : b.birth_day;
      items.push({
        key: `birthday-${b.membership_id}`,
        layer: "birthday",
        title: `${b.name.split(" ")[0]}'s birthday`,
        day,
        starts_at: null,
        href: `/s/${setId}/people/${b.membership_id}`,
        icon: "cake",
        color: colorOf("birthday"),
      });
    }
  }
  if (on("celebration")) {
    for (const c of settings.celebrations) {
      if (c.month - 1 !== month || c.day > daysInMonth) continue;
      items.push({ key: `celebration-${c.id}`, layer: "celebration", title: c.title, day: c.day, starts_at: null, href: null, icon: "sparkle", color: colorOf("celebration") });
    }
  }
  items.sort((a, b) => a.day - b.day || (a.starts_at ?? "").localeCompare(b.starts_at ?? ""));

  const byDay = new Map<number, Item[]>();
  for (const it of items) byDay.set(it.day, [...(byDay.get(it.day) ?? []), it]);

  const firstWeekday = (new Date(Date.UTC(year, month, 1)).getUTCDay() + 6) % 7; // Monday-first
  const cells: Array<number | null> = [...Array<null>(firstWeekday).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];
  const ym = (y: number, m: number) => `${y}-${String(m + 1).padStart(2, "0")}`;
  const prev = month === 0 ? ym(year - 1, 11) : ym(year, month - 1);
  const next = month === 11 ? ym(year + 1, 0) : ym(year, month + 1);
  const isThisMonth = now.y === year && now.m === month;

  const upcoming = (nextUp ?? []).filter((e) => on(e.source_type as string)).slice(0, 6);

  return (
    <div className="mx-auto max-w-[76rem]">
      <PageHeader
        eyebrow={ws.set.name}
        title="Calendar"
        description="Choose what to show, such as events, birthdays and elections, and give each a colour."
        action={
          <>
            <Link href={`/s/${setId}/calendar?month=${prev}`} className="btn btn-ghost btn-sm">← Prev</Link>
            <Link href={`/s/${setId}/calendar`} className="btn btn-ghost btn-sm">Today</Link>
            <Link href={`/s/${setId}/calendar?month=${next}`} className="btn btn-ghost btn-sm">Next →</Link>
          </>
        }
      />

      {!ws.visiting ? <LayerPicker membershipId={ws.membershipId} initial={prefs} /> : null}

      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <Card className="!p-3 sm:!p-5">
          <h2 className="t-h3 mb-3 px-1">{MONTHS[month]} {year}</h2>
          <div className="grid grid-cols-7 gap-1 text-center">
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
              <div key={d} className="pb-1.5 text-[0.62rem] font-semibold uppercase tracking-[0.08em] text-[var(--color-subtle)]">
                {d}
              </div>
            ))}
            {cells.map((day, i) => {
              if (day === null) return <div key={`empty-${i}`} />;
              const list = byDay.get(day) ?? [];
              const isToday = isThisMonth && now.d === day;
              return (
                <div
                  key={day}
                  className={`min-h-[3.6rem] rounded-[var(--radius-sm)] border p-1 text-left sm:min-h-[4.6rem] sm:p-1.5 ${
                    list.length ? "border-[var(--color-line-strong)] bg-[var(--color-surface-2)]" : "border-[var(--color-line)]"
                  } ${isToday ? "ring-2 ring-[var(--color-brand)]" : ""}`}
                >
                  <span className={`tabular text-[0.7rem] font-semibold ${isToday ? "text-[var(--color-brand-deep)]" : "text-[var(--color-subtle)]"}`}>{day}</span>
                  {/* Phones: coloured dots. Larger screens: labels. */}
                  <div className="mt-1 flex flex-wrap gap-0.5 sm:hidden">
                    {list.slice(0, 4).map((e) => (
                      <span key={e.key} className="h-1.5 w-1.5 rounded-full" style={{ background: e.color }} />
                    ))}
                  </div>
                  <ul className="mt-1 hidden space-y-0.5 sm:block">
                    {list.slice(0, 2).map((e) => (
                      <li key={e.key}>
                        {e.href ? (
                          <Link href={e.href} className="block truncate rounded-[3px] px-1 py-1 text-[0.66rem] leading-4 font-semibold text-white" style={{ background: whiteTextFill(e.color) }} title={e.title}>
                            {e.title}
                          </Link>
                        ) : (
                          <span className="block truncate rounded-[3px] px-1 py-1 text-[0.66rem] leading-4 font-semibold text-white" style={{ background: whiteTextFill(e.color) }} title={e.title}>
                            {e.title}
                          </span>
                        )}
                      </li>
                    ))}
                    {list.length > 2 ? <li className="px-1 text-[0.6rem] font-semibold text-[var(--color-subtle)]">+{list.length - 2} more</li> : null}
                  </ul>
                </div>
              );
            })}
          </div>
          <ul className="mt-3 flex flex-wrap gap-x-3 gap-y-1 px-1">
            {LAYERS.filter((l) => on(l.key)).map((l) => (
              <li key={l.key} className="flex items-center gap-1.5 text-[0.68rem] text-[var(--color-muted)]">
                <span className="h-2 w-2 rounded-full" style={{ background: colorOf(l.key) }} /> {l.label}
              </li>
            ))}
          </ul>
        </Card>

        <div className="space-y-5">
          <Card>
            <h2 className="t-h3 mb-3">{isThisMonth ? "This month at a glance" : `${MONTHS[month]} at a glance`}</h2>
            {items.length ? (
              <ul className="space-y-2.5">
                {items.map((e) => {
                  const past = isThisMonth && e.day < now.d;
                  const body = (
                    <>
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[var(--radius-sm)] text-center text-[0.62rem] font-semibold uppercase leading-tight text-white" style={{ background: past ? "var(--color-muted-fill)" : whiteTextFill(e.color) }}>
                        {MONTHS[month].slice(0, 3)}<br />{e.day}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className={`block truncate text-sm font-medium ${past ? "text-[var(--color-muted)]" : ""}`}>{e.title}</span>
                        <span className="block text-xs text-[var(--color-subtle)]">
                          {layerLabel(e.layer)}
                          {e.starts_at ? ` · ${formatTime(e.starts_at)}` : ""}
                          {isThisMonth && e.day === now.d ? " · Today" : ""}
                        </span>
                      </span>
                    </>
                  );
                  return (
                    <li key={e.key}>
                      {e.href ? (
                        <Link href={e.href} className="flex items-center gap-3 rounded-[var(--radius-sm)] p-1 transition hover:bg-[var(--color-surface-2)]">{body}</Link>
                      ) : (
                        <div className="flex items-center gap-3 p-1">{body}</div>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <EmptyState icon="calendar" title="Quiet month" description="Nothing in the layers you've chosen." />
            )}
          </Card>

          <Card>
            <h2 className="t-h3 mb-3">What&apos;s next</h2>
            {upcoming.length ? (
              <ul className="space-y-2.5">
                {upcoming.map((e) => (
                  <li key={`${e.source_type}-${e.id}`}>
                    <Link
                      href={(e.href as string | null) ?? "#"}
                      className="flex items-center gap-3 rounded-[var(--radius-md)] border border-[var(--color-line)] p-3 transition hover:border-[var(--color-line-strong)] hover:bg-[var(--color-surface-2)]"
                    >
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[var(--radius-sm)] text-white" style={{ background: whiteTextFill(colorOf(e.source_type as string)) }}>
                        <Icon name={(e.icon as string | null) ?? "calendar"} size={17} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">{e.title}</p>
                        <p className="truncate text-xs text-[var(--color-subtle)]">
                          {formatDate(e.starts_at as string)}{e.all_day ? "" : ` · ${formatTime(e.starts_at as string)}`}
                        </p>
                      </div>
                      <Badge>{relativeTime(e.starts_at as string)}</Badge>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="py-6 text-center text-sm text-[var(--color-subtle)]">Nothing scheduled yet.</p>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
