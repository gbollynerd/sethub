import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { can, getWorkspace } from "@/lib/workspace";
import { Avatar, Badge, EmptyState, PageHeader, AffiliationChip } from "@/components/ui";
import { IconBriefcase, IconTrophy } from "@/components/icons";
import { LiveSearch, LiveSelect } from "@/components/filters";
import { first } from "@/lib/rows";

export const metadata = { title: "People" };

interface Search {
  q?: string;
  department?: string;
  house?: string;
  hostel?: string;
  prefect?: string;
  employment?: string;
  view?: string;
}

export default async function PeoplePage({
  params,
  searchParams,
}: {
  params: Promise<{ setId: string }>;
  searchParams: Promise<Search>;
}) {
  const { setId } = await params;
  const sp = await searchParams;
  const ws = await getWorkspace(setId);
  const supabase = await createClient();

  let query = supabase
    .from("set_memberships")
    .select(
      `id, user_id, nickname, course, class_arm, was_prefect, prefect_position, joined_at,
       is_founder, verification, department_id, house_id, hostel_id,
       profiles!set_memberships_user_id_fkey!inner ( id, display_name, avatar_url, profession, employment, city, state ),
       set_departments ( id, name, color ),
       institution_houses ( id, name, color ),
       institution_hostels ( id, name )`,
    )
    .eq("set_id", setId)
    .eq("status", "active")
    .order("joined_at", { ascending: false })
    .limit(1000);

  if (sp.department) query = query.eq("department_id", sp.department);
  if (sp.house) query = query.eq("house_id", sp.house);
  if (sp.hostel) query = query.eq("hostel_id", sp.hostel);
  if (sp.prefect === "1") query = query.eq("was_prefect", true);
  if (sp.employment) query = query.eq("profiles.employment", sp.employment);

  const [{ data: members }, { data: houses }, { data: hostels }, { data: bdays }] = await Promise.all([
    query,
    ws.set.institution.has_houses
      ? supabase.from("institution_houses").select("id, name").eq("institution_id", ws.set.institution.id).order("sort_order")
      : Promise.resolve({ data: [] as Array<{ id: string; name: string }> }),
    ws.set.institution.has_hostels
      ? supabase.from("institution_hostels").select("id, name").eq("institution_id", ws.set.institution.id).order("sort_order")
      : Promise.resolve({ data: [] as Array<{ id: string; name: string }> }),
    supabase.rpc("set_birthdays", { p_set: setId, p_days: 31 }),
  ]);

  // Name lives on profiles, so match in one place across name, nickname,
  // course, class and profession.
  const needle = (sp.q ?? "").trim().toLowerCase();
  const rows = (members ?? []).filter((m) => {
    if (!needle) return true;
    const p = first(m.profiles) as { display_name?: string | null; profession?: string | null } | null;
    return [p?.display_name, m.nickname, m.course, m.class_arm, p?.profession]
      .some((v) => (v ?? "").toLowerCase().includes(needle));
  });

  const thisMonth = new Date(new Date().toLocaleString("en-US", { timeZone: "Africa/Lagos" })).getMonth() + 1;
  const bdayBy = new Map(
    ((bdays ?? []) as Array<{ membership_id: string; is_today: boolean; days_until: number; birth_month: number }>)
      .filter((b) => b.is_today || b.birth_month === thisMonth)
      .map((b) => [b.membership_id, b]),
  );

  const chips: Array<{ label: string; href: string; active: boolean }> = [
    { label: "Everyone", href: `/s/${setId}/people`, active: !sp.prefect && !sp.department && !sp.house && !sp.hostel && !sp.employment },
    ...(ws.set.institution.has_prefects
      ? [{ label: "Former prefects", href: `/s/${setId}/people?prefect=1`, active: sp.prefect === "1" }]
      : []),
    { label: "Business owners", href: `/s/${setId}/people?employment=business_owner`, active: sp.employment === "business_owner" },
    { label: "Self-employed", href: `/s/${setId}/people?employment=self_employed`, active: sp.employment === "self_employed" },
  ];

  return (
    <div className="mx-auto max-w-[76rem]">
      <PageHeader
        eyebrow={`${ws.set.name} · ${ws.set.member_count} members`}
        title="People"
        description="Everyone in this set. Filter by department, house, hostel or what they do now — all scoped to this community only."
        action={
          <>
            <Link href={`/s/${setId}/settings/profile`} className="btn btn-primary btn-sm">
              Edit my set profile
            </Link>
            <Link href={`/s/${setId}/people/businesses`} className="btn btn-ghost btn-sm">
              <IconBriefcase size={15} /> Businesses
            </Link>
            <Link href={`/s/${setId}/admin/exco`} className="btn btn-ghost btn-sm">
              <IconTrophy size={15} /> EXCO
            </Link>
          </>
        }
      />

      {/* Filters */}
      <div className="card mb-5 flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
        <LiveSearch placeholder="Search by name, nickname, course or profession…" className="flex-1" />
        {ws.departments.length ? (
          <LiveSelect
            name="department" label="Department" allLabel="All departments" className="sm:w-52"
            options={ws.departments.map((d) => ({ value: d.id, label: d.name }))}
          />
        ) : null}
        {houses?.length ? (
          <LiveSelect
            name="house" label="House" allLabel="All houses" className="sm:w-40"
            options={houses.map((h) => ({ value: h.id, label: h.name }))}
          />
        ) : null}
        {hostels?.length ? (
          <LiveSelect
            name="hostel" label="Hostel" allLabel="All hostels" className="sm:w-40"
            options={hostels.map((h) => ({ value: h.id, label: h.name }))}
          />
        ) : null}
      </div>

      <div className="mb-5 flex flex-wrap gap-2">
        {chips.map((c) => (
          <Link
            key={c.label}
            href={c.href}
            className={`chip transition ${c.active ? "chip-brand" : "hover:border-[var(--color-ink)]"}`}
          >
            {c.label}
          </Link>
        ))}
      </div>

      {rows.length === 0 ? (
        <EmptyState
          icon="people"
          title="Nobody matched that"
          description="Try a different filter, or invite more classmates to join the set."
          action={
            can(ws, "members.invite") ? (
              <Link href={`/s/${setId}/admin/invites`} className="btn btn-primary btn-sm">Create an invite link</Link>
            ) : undefined
          }
        />
      ) : (
        <div className="stagger grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map((m) => {
            const p = first(m.profiles) as {
              display_name: string | null; avatar_url: string | null;
              profession: string | null; employment: string | null;
              city: string | null; state: string | null;
            } | null;
            const dept = first(m.set_departments) as { name: string; color: string | null } | null;
            const house = first(m.institution_houses) as { name: string; color: string | null } | null;
            const hostel = first(m.institution_hostels) as { name: string } | null;

            return (
              <Link key={m.id} href={`/s/${setId}/people/${m.id}`} className="card card-hover flex gap-4 p-5">
                <Avatar name={p?.display_name} src={p?.avatar_url} size={52} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-display text-[0.98rem] font-semibold leading-snug">
                    {p?.display_name ?? "Member"}
                  </p>
                  {bdayBy.get(m.id) ? (
                    <span className={`mt-0.5 inline-block rounded-full px-2 py-0.5 text-[0.66rem] font-semibold ${bdayBy.get(m.id)!.is_today ? "celebrate-banner" : "bg-[var(--color-caution-soft)] text-[var(--color-ink-2)]"}`}>
                      {bdayBy.get(m.id)!.is_today ? "🎂 Birthday today" : `🎂 in ${bdayBy.get(m.id)!.days_until}d`}
                    </span>
                  ) : null}
                  {m.nickname ? (
                    <p className="truncate text-sm text-[var(--color-brand-dark)]">“{m.nickname}”</p>
                  ) : null}
                  <p className="mt-1 truncate text-sm text-[var(--color-muted)]">
                    {p?.profession ?? m.course ?? m.class_arm ?? "Member of this set"}
                  </p>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {house ? <AffiliationChip kind="house" name={house.name} color={house.color} /> : null}
                    {hostel ? <AffiliationChip kind="hostel" name={hostel.name} /> : null}
                    {dept ? <AffiliationChip kind="department" name={dept.name} /> : null}
                    {m.was_prefect ? (
                      <Badge tone="caution" icon="trophy">{m.prefect_position ?? "Prefect"}</Badge>
                    ) : null}
                    {p?.employment === "business_owner" ? (
                      <Badge tone="positive" icon="briefcase">Business owner</Badge>
                    ) : null}
                    {m.is_founder ? <Badge tone="brand">Founder</Badge> : null}
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}

      {rows.length >= 200 ? (
        <p className="mt-6 text-center text-sm text-[var(--color-subtle)]">
          Showing the first 200 members — narrow the search to see more.
        </p>
      ) : null}
    </div>
  );
}

export const dynamic = "force-dynamic";
