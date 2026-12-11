import { plural } from "@/lib/format";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { can, getWorkspace } from "@/lib/workspace";
import { Avatar, Badge, EmptyState, PageHeader, AffiliationChip } from "@/components/ui";
import { IconBriefcase, IconTrophy } from "@/components/icons";
import { LiveSearch, LiveSelect } from "@/components/filters";
import { first } from "@/lib/rows";
import { Pagination } from "@/components/pagination";
import { PeopleToolbar } from "@/components/people/people-toolbar";
import { PER_PAGE_OPTIONS, clampPage, readPaging, withParams } from "@/lib/paging";

export const metadata = { title: "People" };

interface Search {
  q?: string;
  department?: string;
  house?: string;
  hostel?: string;
  prefect?: string;
  employment?: string;
  view?: string;
  sort?: string;
  dir?: string;
  page?: string;
  per?: string;
}

type SortKey = "first_name" | "last_name" | "student_id" | "class" | "house" | "hostel" | "department" | "recent";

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
       profiles!set_memberships_user_id_fkey!inner ( id, display_name, first_name, last_name, avatar_url, profession, employment, city, state ),
       set_departments ( id, name, color ),
       institution_houses ( id, name, color ),
       institution_hostels ( id, name )`,
    )
    .eq("set_id", setId)
    .eq("status", "active")
    .order("joined_at", { ascending: false })
    .limit(5000);

  if (sp.department) query = query.eq("department_id", sp.department);
  if (sp.house) query = query.eq("house_id", sp.house);
  if (sp.hostel) query = query.eq("hostel_id", sp.hostel);
  if (sp.prefect === "1") query = query.eq("was_prefect", true);
  if (sp.employment) query = query.eq("profiles.employment", sp.employment);

  const [{ data: members }, { data: houses }, { data: hostels }, { data: bdays }, { data: sids }] = await Promise.all([
    query,
    ws.set.institution.has_houses
      ? supabase.from("institution_houses").select("id, name").eq("institution_id", ws.set.institution.id).order("sort_order")
      : Promise.resolve({ data: [] as Array<{ id: string; name: string }> }),
    ws.set.institution.has_hostels
      ? supabase.from("institution_hostels").select("id, name").eq("institution_id", ws.set.institution.id).order("sort_order")
      : Promise.resolve({ data: [] as Array<{ id: string; name: string }> }),
    supabase.rpc("set_birthdays", { p_set: setId, p_days: 31 }),
    // Only the student IDs this viewer may see: their own, ones members chose
    // to share, or all of them for people with the permission.
    supabase.rpc("member_student_ids", { p_set: setId }),
  ]);
  const studentIds = new Map(
    ((sids ?? []) as Array<{ membership_id: string; student_id: string }>).map((r) => [r.membership_id, r.student_id]),
  );

  // Name lives on profiles, so match in one place across name, nickname,
  // course, class, profession and any student ID the viewer may see.
  const needle = (sp.q ?? "").trim().toLowerCase();
  type P = { display_name?: string | null; first_name?: string | null; last_name?: string | null; profession?: string | null };
  const filtered = (members ?? []).filter((m) => {
    if (!needle) return true;
    const p = first(m.profiles) as P | null;
    return [p?.display_name, p?.first_name, p?.last_name, m.nickname, m.course, m.class_arm, p?.profession, studentIds.get(m.id)]
      .some((v) => (v ?? "").toLowerCase().includes(needle));
  });

  // Sorting. Empty values always go last, whichever direction.
  const isUni = ws.set.institution.has_departments;
  const SORTS: Array<{ value: SortKey; label: string; show: boolean }> = [
    { value: "first_name", label: "First name", show: true },
    { value: "last_name", label: "Last name", show: true },
    { value: "student_id", label: "Student number", show: studentIds.size > 0 },
    { value: "class", label: isUni ? "Course" : "Class", show: true },
    { value: "house", label: "House", show: !!houses?.length },
    { value: "hostel", label: "Hostel", show: !!hostels?.length },
    { value: "department", label: "Department", show: ws.departments.length > 0 },
    { value: "recent", label: "Recently joined", show: true },
  ];
  const sortOptions = SORTS.filter((o) => o.show);
  const sort: SortKey = (sortOptions.find((o) => o.value === sp.sort)?.value ?? "first_name") as SortKey;
  const dir: "asc" | "desc" = sp.dir === "desc" ? "desc" : "asc";
  const view: "grid" | "list" = sp.view === "list" ? "list" : "grid";

  const nameParts = (m: (typeof filtered)[number]) => {
    const p = first(m.profiles) as P | null;
    const full = (p?.display_name ?? "").trim();
    const firstName = (p?.first_name ?? "").trim() || full.split(/\s+/)[0] || "";
    const lastName = (p?.last_name ?? "").trim() || (full.includes(" ") ? full.split(/\s+/).slice(-1)[0] : "");
    return { firstName, lastName };
  };
  const keyOf = (m: (typeof filtered)[number]): string => {
    switch (sort) {
      case "first_name": return nameParts(m).firstName;
      case "last_name": return nameParts(m).lastName;
      case "student_id": return studentIds.get(m.id) ?? "";
      case "class": return (m.course ?? m.class_arm ?? "") as string;
      case "house": return (first(m.institution_houses) as { name: string } | null)?.name ?? "";
      case "hostel": return (first(m.institution_hostels) as { name: string } | null)?.name ?? "";
      case "department": return (first(m.set_departments) as { name: string } | null)?.name ?? "";
      case "recent": return (m.joined_at as string) ?? "";
    }
  };
  const collator = new Intl.Collator("en", { numeric: true, sensitivity: "base" });
  const sorted = [...filtered].sort((a, b) => {
    const ka = keyOf(a), kb = keyOf(b);
    if (!ka && !kb) return 0;
    if (!ka) return 1;
    if (!kb) return -1;
    // "Recently joined" reads newest first when ascending.
    const c = sort === "recent" ? kb.localeCompare(ka) : collator.compare(ka, kb);
    if (c !== 0) return dir === "asc" ? c : -c;
    return collator.compare(nameParts(a).firstName, nameParts(b).firstName);
  });

  // Paging.
  const { per, page: requested } = readPaging(sp, { allowed: PER_PAGE_OPTIONS });
  const { page, from } = clampPage(requested, per, sorted.length);
  const rows = sorted.slice(from, from + per);
  const path = `/s/${setId}/people`;
  const spRecord = sp as Record<string, string | undefined>;
  const sortHref = (key: SortKey) =>
    withParams(path, spRecord, { sort: key === "first_name" ? null : key, dir: sort === key && dir === "asc" ? "desc" : null, page: null });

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
        eyebrow={`${ws.set.name} · ${plural(ws.set.member_count, "member")}`}
        title="People"
        description="Everyone in this set. Filter by department, house, hostel or occupation."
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
        <LiveSearch placeholder="Search by name, nickname, student number or profession…" className="flex-1" />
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

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <p className="text-sm text-[var(--color-muted)]">
          <span className="tabular font-semibold text-[var(--color-ink)]">{sorted.length.toLocaleString()}</span>{" "}
          {sorted.length === 1 ? "member" : "members"}
          {needle ? <> matching &ldquo;{sp.q}&rdquo;</> : null}
        </p>
        <PeopleToolbar view={view} sort={sort} dir={dir} per={per} sortOptions={sortOptions} perOptions={PER_PAGE_OPTIONS} />
      </div>

      {rows.length === 0 ? (
        <EmptyState
          icon="people"
          title="No members match your search"
          description="Try a different filter, or invite more classmates to join the set."
          action={
            can(ws, "members.invite") ? (
              <Link href={`/s/${setId}/admin/invites`} className="btn btn-primary btn-sm">Create an invite link</Link>
            ) : undefined
          }
        />
      ) : view === "list" ? (
        <div className="card overflow-hidden p-0">
          <div className="max-h-[70vh] overflow-auto">
            <table className="w-full min-w-[46rem] text-left text-sm">
              <thead className="sticky top-0 z-10 bg-[var(--color-surface-2)] text-xs uppercase tracking-wide text-[var(--color-muted)] shadow-[0_1px_0_var(--color-line)]">
                <tr>
                  <SortHeader label="First name" active={sort === "first_name"} dir={dir} href={sortHref("first_name")} sticky />
                  <SortHeader label="Last name" active={sort === "last_name"} dir={dir} href={sortHref("last_name")} />
                  {studentIds.size ? <SortHeader label="Student no." active={sort === "student_id"} dir={dir} href={sortHref("student_id")} /> : null}
                  <SortHeader label={isUni ? "Course" : "Class"} active={sort === "class"} dir={dir} href={sortHref("class")} />
                  {houses?.length ? <SortHeader label="House" active={sort === "house"} dir={dir} href={sortHref("house")} /> : null}
                  {hostels?.length ? <SortHeader label="Hostel" active={sort === "hostel"} dir={dir} href={sortHref("hostel")} /> : null}
                  {ws.departments.length ? <SortHeader label="Department" active={sort === "department"} dir={dir} href={sortHref("department")} /> : null}
                  <th scope="col" className="px-4 py-3 font-semibold">Occupation</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((m) => {
                  const p = first(m.profiles) as { display_name: string | null; avatar_url: string | null; profession: string | null } | null;
                  const { firstName, lastName } = nameParts(m);
                  const house = first(m.institution_houses) as { name: string } | null;
                  const hostel = first(m.institution_hostels) as { name: string } | null;
                  const dept = first(m.set_departments) as { name: string } | null;
                  const href = `/s/${setId}/people/${m.id}`;
                  const dash = <span className="text-[var(--color-subtle)]">–</span>;
                  return (
                    <tr key={m.id} className="group border-t border-[var(--color-line)] transition-colors hover:bg-[var(--color-canvas-2)]">
                      <td className="sticky left-0 bg-[var(--color-surface)] px-4 py-2.5 group-hover:bg-[var(--color-canvas-2)]">
                        <Link href={href} className="flex items-center gap-2.5 font-semibold hover:underline">
                          <Avatar name={p?.display_name} src={p?.avatar_url} size={30} />
                          {firstName || "Member"}
                        </Link>
                      </td>
                      <td className="px-4 py-2.5"><Link href={href} className="hover:underline">{lastName || dash}</Link></td>
                      {studentIds.size ? <td className="tabular px-4 py-2.5">{studentIds.get(m.id) ?? dash}</td> : null}
                      <td className="px-4 py-2.5">{(m.course ?? m.class_arm) || dash}</td>
                      {houses?.length ? <td className="px-4 py-2.5">{house?.name ?? dash}</td> : null}
                      {hostels?.length ? <td className="px-4 py-2.5">{hostel?.name ?? dash}</td> : null}
                      {ws.departments.length ? <td className="px-4 py-2.5">{dept?.name ?? dash}</td> : null}
                      <td className="max-w-[14rem] truncate px-4 py-2.5 text-[var(--color-muted)]">{p?.profession ?? dash}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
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
                  {studentIds.get(m.id) ? (
                    <p className="tabular mt-0.5 truncate text-xs text-[var(--color-subtle)]">Student no. {studentIds.get(m.id)}</p>
                  ) : null}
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

      <Pagination path={path} searchParams={spRecord} page={page} per={per} total={sorted.length} noun="members" />
    </div>
  );
}

function SortHeader({ label, active, dir, href, sticky }: { label: string; active: boolean; dir: "asc" | "desc"; href: string; sticky?: boolean }) {
  return (
    <th
      scope="col"
      aria-sort={active ? (dir === "asc" ? "ascending" : "descending") : "none"}
      className={`px-4 py-3 font-semibold ${sticky ? "sticky left-0 z-10 bg-[var(--color-surface-2)]" : ""}`}
    >
      <Link href={href} scroll={false} className={`inline-flex items-center gap-1 hover:text-[var(--color-ink)] ${active ? "text-[var(--color-ink)]" : ""}`}>
        {label}
        <span aria-hidden="true" className={active ? "" : "opacity-30"}>{active ? (dir === "asc" ? "↑" : "↓") : "↕"}</span>
      </Link>
    </th>
  );
}

export const dynamic = "force-dynamic";
