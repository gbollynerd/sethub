import { plural, relativeTime } from "@/lib/format";
import Link from "next/link";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { can, getWorkspace } from "@/lib/workspace";
import { Avatar, EmptyState, PageHeader } from "@/components/ui";
import { IconBriefcase, IconChevron, IconExco } from "@/components/icons";
import { LiveSearch } from "@/components/filters";
import { first } from "@/lib/rows";
import { PeopleToolbar } from "@/components/people/people-toolbar";
import { ActiveMemberFilters, MemberFilterButton } from "@/components/admin/member-filters";
import { decodeFilters, type FilterColumn } from "@/lib/member-filters";
import { PER_PAGE_OPTIONS, readPaging, withParams } from "@/lib/paging";

export const metadata = { title: "People" };
export const dynamic = "force-dynamic";

interface Search {
  q?: string;
  f?: string;
  letter?: string;
  view?: string;
  sort?: string;
  dir?: string;
  page?: string;
  per?: string;
  more?: string;
}

type SortKey = "first_name" | "last_name" | "student_id" | "class" | "house" | "hostel" | "department" | "recent";

const EMPLOYMENT_LABELS: Record<string, string> = {
  employed: "Employed",
  self_employed: "Self-employed",
  business_owner: "Business owner",
  seeking: "Looking for work",
  unemployed: "Not working",
  student: "Student",
  retired: "Retired",
  other: "Other",
};

const LETTERS = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ", "#"];

// Above this many members the list is the better default on desktop.
const LIST_DEFAULT_ABOVE = 2000;

type Detail = {
  id: string;
  nickname: string | null;
  course: string | null;
  class_arm: string | null;
  was_prefect: boolean | null;
  prefect_position: string | null;
  is_founder: boolean | null;
  joined_at: string | null;
  profiles: unknown;
  set_departments: unknown;
  institution_houses: unknown;
  institution_hostels: unknown;
};
type Prof = {
  display_name: string | null; first_name: string | null; last_name: string | null;
  avatar_url: string | null; profession: string | null; employment: string | null; city: string | null;
};

export default async function PeoplePage({
  params,
  searchParams,
}: {
  params: Promise<{ setId: string }>;
  searchParams: Promise<Search>;
}) {
  const { setId } = await params;
  const sp = await searchParams;
  const [ws, supabase, cookieStore] = await Promise.all([getWorkspace(setId), createClient(), cookies()]);
  const path = `/s/${setId}/people`;
  const spRecord = sp as Record<string, string | undefined>;
  const isUni = ws.set.institution.has_departments;

  // Filter choices come from values that actually occur in this set.
  const { data: facetRows } = await supabase.rpc("people_facets", { p_set: setId });
  const facets = (facetRows ?? []) as Array<{ kind: string; value: string; n: number }>;
  const choicesOf = (kind: string) =>
    facets.filter((f) => f.kind === kind).map((f) => f.value).sort((a, b) => a.localeCompare(b));
  const employmentChoices = facets
    .filter((f) => f.kind === "employment")
    .map((f) => EMPLOYMENT_LABELS[f.value] ?? f.value)
    .sort((a, b) => a.localeCompare(b));

  const filterColumns: FilterColumn[] = [
    ...(choicesOf("department").length ? [{ key: "department", label: "Department", kind: "choice" as const, choices: choicesOf("department"), ops: ["is" as const] }] : []),
    ...(choicesOf("house").length ? [{ key: "house", label: "House", kind: "choice" as const, choices: choicesOf("house"), ops: ["is" as const] }] : []),
    ...(choicesOf("hostel").length ? [{ key: "hostel", label: "Hostel", kind: "choice" as const, choices: choicesOf("hostel"), ops: ["is" as const] }] : []),
    ...(ws.set.institution.has_prefects ? [{ key: "prefect", label: "Former prefect", kind: "choice" as const, choices: ["Yes", "No"], ops: ["is" as const] }] : []),
    ...(employmentChoices.length ? [{ key: "employment", label: "Work status", kind: "choice" as const, choices: employmentChoices, ops: ["is" as const] }] : []),
    ...(choicesOf("city").length ? [{ key: "city", label: "City", kind: "choice" as const, choices: choicesOf("city"), ops: ["is" as const] }] : []),
    { key: "profession", label: "Profession", kind: "text", ops: ["contains"] },
  ];
  const filters = decodeFilters(sp.f, filterColumns);
  const val = (key: string) => filters.filter((f) => f.col === key).at(-1)?.value ?? null;
  const employmentValue = (() => {
    const label = val("employment");
    if (!label) return null;
    return Object.entries(EMPLOYMENT_LABELS).find(([, l]) => l === label)?.[0] ?? label;
  })();
  const filterArgs = {
    p_department: val("department"),
    p_house: val("house"),
    p_hostel: val("hostel"),
    p_prefect: val("prefect") === "Yes" ? true : val("prefect") === "No" ? false : null,
    p_employment: employmentValue,
    p_city: val("city"),
    p_profession: val("profession"),
  };

  // Sorting and letter jump.
  const SORTS: Array<{ value: SortKey; label: string }> = [
    { value: "first_name", label: "First name" },
    { value: "last_name", label: "Last name" },
    { value: "student_id", label: "Student number" },
    { value: "class", label: isUni ? "Course" : "Class" },
    ...(choicesOf("house").length ? [{ value: "house" as const, label: "House" }] : []),
    ...(choicesOf("hostel").length ? [{ value: "hostel" as const, label: "Hostel" }] : []),
    ...(choicesOf("department").length ? [{ value: "department" as const, label: "Department" }] : []),
    { value: "recent", label: "Recently joined" },
  ];
  const sort: SortKey = (SORTS.find((o) => o.value === sp.sort)?.value ?? "first_name") as SortKey;
  const dir: "asc" | "desc" = sp.dir === "desc" ? "desc" : "asc";
  const byName = sort === "first_name" || sort === "last_name";
  const letter = byName && sp.letter && LETTERS.includes(sp.letter.toUpperCase()) ? sp.letter.toUpperCase() : null;
  const q = (sp.q ?? "").trim();

  // Paging: desktop pages; phones add more with "Show more".
  const { per, page } = readPaging(sp, { allowed: PER_PAGE_OPTIONS });
  const more = Math.min(Math.max(Number(sp.more) || 1, 1), 20);
  const limit = Math.min(per * more, 480);
  const offset = (page - 1) * per;

  const browsing = !q && !filters.length && !letter && page === 1 && more === 1;
  const [{ data: hitRows }, { data: letterRows }, { data: nearRows }, { data: bdays }, { data: onlineRows }] = await Promise.all([
    supabase.rpc("people_directory", {
      p_set: setId, p_q: q || null, ...filterArgs, p_letter: letter,
      p_sort: sort, p_dir: dir, p_limit: limit, p_offset: offset,
    }),
    byName
      ? supabase.rpc("people_letters", { p_set: setId, p_by: sort, p_q: q || null, ...filterArgs })
      : Promise.resolve({ data: [] }),
    browsing ? supabase.rpc("your_people", { p_set: setId, p_limit: 12 }) : Promise.resolve({ data: [] }),
    supabase.rpc("set_birthdays", { p_set: setId, p_days: 31 }),
    supabase.rpc("set_online_members", { p_set: setId }),
  ]);
  // Members with SetHub open in the last two minutes.
  const online = new Set((onlineRows ?? []) as string[]);
  const hits = (hitRows ?? []) as Array<{ membership_id: string; student_id: string | null; total: number }>;
  const total = Number(hits[0]?.total ?? 0);
  const studentIds = new Map(hits.filter((h) => h.student_id).map((h) => [h.membership_id, h.student_id as string]));
  const near = (nearRows ?? []) as Array<{ membership_id: string; reason: string }>;
  const letterCounts = new Map(((letterRows ?? []) as Array<{ letter: string; n: number }>).map((l) => [l.letter, Number(l.n)]));

  // Full details for just the people on screen (and the near-you strip).
  const ids = [...new Set([...hits.map((h) => h.membership_id), ...near.map((n) => n.membership_id)])];
  const { data: details } = ids.length
    ? await supabase
        .from("set_memberships")
        .select(
          `id, nickname, course, class_arm, was_prefect, prefect_position, is_founder, joined_at,
           profiles!set_memberships_user_id_fkey ( display_name, first_name, last_name, avatar_url, profession, employment, city ),
           set_departments ( name ), institution_houses ( name ), institution_hostels ( name )`,
        )
        .in("id", ids)
    : { data: [] as Detail[] };
  const byId = new Map(((details ?? []) as Detail[]).map((d) => [d.id, d]));
  const rows = hits.map((h) => byId.get(h.membership_id)).filter((d): d is Detail => !!d);
  const nearPeople = near
    .map((n) => ({ d: byId.get(n.membership_id), reason: n.reason }))
    .filter((n): n is { d: Detail; reason: string } => !!n.d);

  const thisMonth = new Date(new Date().toLocaleString("en-US", { timeZone: "Africa/Lagos" })).getMonth() + 1;
  const bdayBy = new Map(
    ((bdays ?? []) as Array<{ membership_id: string; is_today: boolean; days_until: number; birth_month: number }>)
      .filter((b) => b.is_today || b.birth_month === thisMonth)
      .map((b) => [b.membership_id, b]),
  );

  // View: the URL wins, then this device's last choice, then a size-based default.
  const savedView = cookieStore.get("sh_people_view")?.value;
  const view: "grid" | "list" =
    sp.view === "list" || sp.view === "grid" ? sp.view
    : savedView === "list" || savedView === "grid" ? savedView
    : ws.set.member_count > LIST_DEFAULT_ABOVE ? "list" : "grid";

  const info = (d: Detail) => {
    const p = first(d.profiles) as Prof | null;
    const full = (p?.display_name ?? "").trim();
    const firstName = (p?.first_name ?? "").trim() || full.split(/\s+/)[0] || "";
    const lastName = (p?.last_name ?? "").trim() || (full.includes(" ") ? full.split(/\s+/).slice(-1)[0] : "");
    const house = (first(d.institution_houses) as { name: string } | null)?.name ?? null;
    const hostel = (first(d.institution_hostels) as { name: string } | null)?.name ?? null;
    const dept = (first(d.set_departments) as { name: string } | null)?.name ?? null;
    const cls = d.course ?? d.class_arm ?? null;
    // One key fact for cards and phone rows.
    const fact = house ?? cls ?? dept ?? p?.profession ?? hostel ?? null;
    return { p, name: full || "Member", firstName, lastName, house, hostel, dept, cls, fact };
  };

  // The line under a name shows what you sorted or filtered by, so the list
  // explains itself (e.g. sorted by house → each person's house). Sorting by
  // first or last name falls back to the most useful other fact.
  const subtitle = (d: Detail): { text: string; muted: boolean } => {
    const i = info(d);
    const parts: string[] = [];
    let missing: string | null = null;
    const add = (v: string | null | undefined, missingLabel: string) => {
      if (v && !parts.includes(v)) parts.push(v);
      else if (!v && !missing) missing = missingLabel;
    };
    switch (sort) {
      case "student_id": add(studentIds.get(d.id) ? `Student no. ${studentIds.get(d.id)}` : null, "No student number"); break;
      case "class": add(i.cls, isUni ? "No course added" : "No class added"); break;
      case "house": add(i.house, "No house added"); break;
      case "hostel": add(i.hostel, "No hostel added"); break;
      case "department": add(i.dept, "No department"); break;
      case "recent": add(d.joined_at ? `Joined ${relativeTime(d.joined_at)}` : null, "Joined"); break;
    }
    for (const f of filters) {
      switch (f.col) {
        case "department": add(i.dept, "No department"); break;
        case "house": add(i.house, "No house added"); break;
        case "hostel": add(i.hostel, "No hostel added"); break;
        case "city": add(i.p?.city, "No city added"); break;
        case "profession": add(i.p?.profession, "No profession added"); break;
        case "employment": add(i.p?.employment ? EMPLOYMENT_LABELS[i.p.employment] ?? i.p.employment : null, "Work status not added"); break;
        case "prefect": add(d.was_prefect ? (d.prefect_position || "Former prefect") : "Not a prefect", ""); break;
      }
    }
    if (parts.length) return { text: parts.join(" · "), muted: false };
    if (missing) return { text: missing, muted: true };
    // Sorted by name: the same facts for everyone (class/course and house), so rows compare at a glance.
    const usual = [i.cls, i.house ?? i.dept].filter(Boolean).join(" · ") || i.p?.profession || i.hostel;
    return { text: usual || "Member of this set", muted: !usual };
  };
  const subtitleCls = (muted: boolean) =>
    `block truncate text-sm ${muted ? "italic text-[var(--color-subtle)]" : "text-[var(--color-muted)]"}`;

  const pages = Math.max(1, Math.ceil(total / per));
  const approx = (n: number) => (n >= 10_000 ? `about ${(Math.round(n / 1000) * 1000).toLocaleString()}` : n.toLocaleString());
  const shown = Math.min(offset + rows.length, total);
  const canMore = offset + limit < total && limit < 480;
  const sortHref = (key: SortKey) =>
    withParams(path, spRecord, { sort: key === "first_name" ? null : key, dir: sort === key && dir === "asc" ? "desc" : null, page: null, more: null, letter: null });
  const showStudentCol = studentIds.size > 0;
  const hasHouses = choicesOf("house").length > 0;
  const hasHostels = choicesOf("hostel").length > 0;
  const hasDepts = choicesOf("department").length > 0;
  const dash = <span className="text-[var(--color-subtle)]">–</span>;
  const birthday = (id: string) => {
    const b = bdayBy.get(id);
    if (!b) return null;
    return (
      <span className={`ml-1.5 inline-block shrink-0 rounded-full px-1.5 py-px align-middle text-[0.66rem] font-semibold ${b.is_today ? "bg-[var(--color-brand-panel)] text-white" : "bg-[var(--color-caution-soft)] text-[var(--color-ink-2)]"}`}>
        {b.is_today ? "🎂 Today" : `🎂 ${b.days_until}d`}
      </span>
    );
  };

  // Tiny green dot in the top-right corner of a card or row: online now.
  const onlineDot = (id: string, pos = "right-3 top-3") =>
    online.has(id) ? (
      <span className={`pointer-events-none absolute ${pos} flex h-2.5 w-2.5`} title="Online now">
        <span className="h-2.5 w-2.5 rounded-full bg-[var(--color-online)] ring-2 ring-[var(--color-surface)]" />
        <span className="sr-only">Online now</span>
      </span>
    ) : null;

  // Near-you people follow the page's sort too.
  const sortValue = (d: Detail): string | number | null => {
    const i = info(d);
    switch (sort) {
      case "first_name": return (i.firstName || i.name).toLowerCase();
      case "last_name": return (i.lastName || i.name).toLowerCase();
      case "student_id": return studentIds.get(d.id) ?? null;
      case "class": return i.cls?.toLowerCase() ?? null;
      case "house": return i.house?.toLowerCase() ?? null;
      case "hostel": return i.hostel?.toLowerCase() ?? null;
      case "department": return i.dept?.toLowerCase() ?? null;
      case "recent": return d.joined_at ? -new Date(d.joined_at).getTime() : null; // newest first
    }
  };
  const sortedNear = [...nearPeople].sort((a, b) => {
    const x = sortValue(a.d), y = sortValue(b.d);
    if (x === null && y === null) return 0;
    if (x === null) return 1; // missing values last
    if (y === null) return -1;
    const c = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true });
    return dir === "asc" ? c : -c;
  });
  nearPeople.splice(0, nearPeople.length, ...sortedNear);

  // The same layout for every list on the page: rows on phones; cards or a
  // sortable table on larger screens, following the Grid/List choice.
  const renderPeople = (list: Detail[], sub: (d: Detail) => { text: string; muted: boolean }) => (
    <>
      <ul className="card divide-y divide-[var(--color-line)] overflow-hidden p-0 sm:hidden">
        {list.map((d) => {
          const i = info(d);
          const st = sub(d);
          return (
            <li key={d.id}>
              <Link href={`${path}/${d.id}`} className="relative flex min-h-16 items-center gap-3 px-3.5 py-2.5 active:bg-[var(--color-surface-2)]">
                {onlineDot(d.id, "right-3 top-2.5")}
                <Avatar name={i.name} src={i.p?.avatar_url} size={40} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center">
                    <span className="truncate font-semibold">{i.name}</span>
                    {birthday(d.id)}
                  </span>
                  <span className={subtitleCls(st.muted)}>{st.text}</span>
                </span>
                <IconChevron size={14} className="shrink-0 text-[var(--color-subtle)]" />
              </Link>
            </li>
          );
        })}
      </ul>

      <div className="hidden sm:block">
        {view === "list" ? (
          <div className="card overflow-hidden p-0">
            <div className="scroll-slim overflow-x-auto" role="region" aria-label="Members table" tabIndex={0}>
              <table className="w-full min-w-[46rem] whitespace-nowrap text-left text-sm">
                <thead className="bg-[var(--color-surface-2)] text-xs uppercase tracking-wide text-[var(--color-muted)] shadow-[0_1px_0_var(--color-line)]">
                  <tr>
                    <SortHeader label="First name" active={sort === "first_name"} dir={dir} href={sortHref("first_name")} sticky />
                    <SortHeader label="Last name" active={sort === "last_name"} dir={dir} href={sortHref("last_name")} />
                    {showStudentCol ? <SortHeader label="Student no." active={sort === "student_id"} dir={dir} href={sortHref("student_id")} /> : null}
                    <SortHeader label={isUni ? "Course" : "Class"} active={sort === "class"} dir={dir} href={sortHref("class")} />
                    {hasHouses ? <SortHeader label="House" active={sort === "house"} dir={dir} href={sortHref("house")} /> : null}
                    {hasHostels ? <SortHeader label="Hostel" active={sort === "hostel"} dir={dir} href={sortHref("hostel")} /> : null}
                    {hasDepts ? <SortHeader label="Department" active={sort === "department"} dir={dir} href={sortHref("department")} /> : null}
                    <th scope="col" className="px-4 py-3 font-semibold">City</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Profession</th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((d) => {
                    const i = info(d);
                    const href = `${path}/${d.id}`;
                    return (
                      <tr key={d.id} className="group border-t border-[var(--color-line)] transition-colors hover:bg-[var(--color-canvas-2)]">
                        <td className="sticky left-0 bg-[var(--color-surface)] px-4 py-2.5 group-hover:bg-[var(--color-canvas-2)]">
                          <Link href={href} className="flex items-center gap-2.5 font-semibold hover:underline">
                            <Avatar name={i.name} src={i.p?.avatar_url} size={30} />
                            {i.firstName || "Member"}
                            {online.has(d.id) ? (
                              <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--color-online)]" title="Online now">
                                <span className="sr-only">Online now</span>
                              </span>
                            ) : null}
                            {birthday(d.id)}
                          </Link>
                        </td>
                        <td className="px-4 py-2.5"><Link href={href} className="hover:underline">{i.lastName || dash}</Link></td>
                        {showStudentCol ? <td className="tabular px-4 py-2.5">{studentIds.get(d.id) ?? dash}</td> : null}
                        <td className="px-4 py-2.5">{i.cls || dash}</td>
                        {hasHouses ? <td className="px-4 py-2.5">{i.house ?? dash}</td> : null}
                        {hasHostels ? <td className="px-4 py-2.5">{i.hostel ?? dash}</td> : null}
                        {hasDepts ? <td className="px-4 py-2.5">{i.dept ?? dash}</td> : null}
                        <td className="px-4 py-2.5 text-[var(--color-muted)]">{i.p?.city ?? dash}</td>
                        <td className="max-w-[14rem] truncate px-4 py-2.5 text-[var(--color-muted)]">{i.p?.profession ?? dash}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {list.map((d) => {
              const i = info(d);
              const st = sub(d);
              return (
                <Link key={d.id} href={`${path}/${d.id}`} className="card card-hover relative flex items-center gap-3 p-4">
                  {onlineDot(d.id)}
                  <Avatar name={i.name} src={i.p?.avatar_url} size={46} />
                  <span className="min-w-0 flex-1">
                    {/* Full names wrap to a second line rather than being cut off in narrow columns. */}
                    <span className="line-clamp-2 break-words font-display text-[0.98rem] font-semibold leading-snug" title={i.name}>
                      {i.name}
                      {birthday(d.id)}
                    </span>
                    <span className={`mt-0.5 ${subtitleCls(st.muted)}`}>{st.text}</span>
                  </span>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </>
  );

  return (
    <div className="mx-auto max-w-[76rem]">
      <PageHeader
        title="People"
        description={`${plural(ws.set.member_count, "member")} in ${ws.set.name}. Search by name, or filter by house, hostel, department, city or work.`}
        action={
          <>
            {/* Phones: "My profile" opens the profile itself (it has its own Edit). */}
            {!ws.visiting ? <Link href={`/s/${setId}/people/${ws.membershipId}`} className="btn btn-primary btn-sm sm:hidden">
              My profile
            </Link> : null}
            {!ws.visiting ? <Link href={`/s/${setId}/settings/profile`} className="btn btn-primary btn-sm hidden sm:inline-flex">
              Edit my set profile
            </Link> : null}
            <Link href={`/s/${setId}/people/businesses`} className="btn btn-ghost btn-sm"><IconBriefcase size={15} /> Businesses</Link>
            <Link href={`/s/${setId}/excos`} className="btn btn-ghost btn-sm"><IconExco size={15} /> EXCO</Link>
          </>
        }
      />

      {/* Search first. Sticks under the top bar on phones. */}
      <div className="sticky top-[3.6rem] z-20 -mx-4 mb-3 border-b border-[var(--color-line)] bg-[var(--color-canvas)]/95 px-4 py-2.5 backdrop-blur-md sm:static sm:mx-0 sm:mb-4 sm:border-0 sm:bg-transparent sm:p-0 sm:backdrop-blur-none">
        <div className="flex items-center gap-2">
          <LiveSearch placeholder="Name, class or job" label="Search people by name, class or job" className="min-w-0 flex-1" />
          <MemberFilterButton columns={filterColumns} filters={filters} />
        </div>
      </div>
      <ActiveMemberFilters columns={filterColumns} filters={filters} />

      {/* One set of controls for the whole page: view, sort and page size apply to
          "Your people" and to everyone below it. */}
      <div className="mb-4 flex sm:justify-end">
        <PeopleToolbar view={view} sort={sort} dir={dir} per={per} sortOptions={SORTS} perOptions={PER_PAGE_OPTIONS} />
      </div>

      {/* Your people: shown while browsing, before the full list, in the same layout. */}
      {nearPeople.length ? (
        <section aria-labelledby="near-you" className="mb-7">
          <h2 id="near-you" className="mb-2.5 font-display text-[1.05rem] font-semibold">
            Your people
            <span className="ml-2 text-sm font-normal text-[var(--color-muted)]">{plural(nearPeople.length, "member")}</span>
          </h2>
          {/* The line under each name follows the sort and filters, exactly like the list below. */}
          {renderPeople(nearPeople.map((n) => n.d), subtitle)}
        </section>
      ) : null}

      {/* A–Z jump when sorted by name. */}
      {byName && (total > per || letter) ? (
        <nav aria-label="Jump to letter" className="scroll-slim -mx-4 mb-3 flex gap-1 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
          <Link
            href={withParams(path, spRecord, { letter: null, page: null, more: null })}
            scroll={false}
            className={`grid h-9 min-w-9 shrink-0 place-items-center rounded-full px-2.5 text-sm font-semibold ${!letter ? "bg-[var(--color-inverse)] text-[var(--color-on-inverse)]" : "text-[var(--color-muted)] hover:bg-[var(--color-surface-2)]"}`}
          >
            All
          </Link>
          {LETTERS.map((l) =>
            letterCounts.get(l) ? (
              <Link
                key={l}
                href={withParams(path, spRecord, { letter: l, page: null, more: null })}
                scroll={false}
                aria-current={letter === l ? "true" : undefined}
                title={`${plural(letterCounts.get(l) ?? 0, "member")}`}
                className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-sm font-semibold ${letter === l ? "bg-[var(--color-inverse)] text-[var(--color-on-inverse)]" : "text-[var(--color-ink)] hover:bg-[var(--color-surface-2)]"}`}
              >
                {l}
              </Link>
            ) : (
              <span key={l} aria-hidden="true" className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-sm text-[var(--color-line-strong)]">{l}</span>
            ),
          )}
        </nav>
      ) : null}

      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-[1.05rem] font-semibold">
          {nearPeople.length ? "Everyone" : null}
          <span className={`text-sm font-normal text-[var(--color-muted)] ${nearPeople.length ? "ml-2" : ""}`}>
            <span className="tabular font-semibold text-[var(--color-ink)]">{approx(total)}</span>{" "}
            {total === 1 ? "member" : "members"}
            {q ? <> matching &ldquo;{q}&rdquo;</> : null}
            {letter ? <> starting with {letter === "#" ? "a number or symbol" : letter}</> : null}
          </span>
        </h2>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          icon="people"
          title="No one matches"
          description={q || filters.length || letter ? "Try another spelling, or remove a filter." : "Invite your classmates and they will show up here."}
          action={
            q || filters.length || letter ? (
              <Link href={withParams(path, {}, { view: sp.view, sort: sp.sort, dir: sp.dir })} className="btn btn-primary btn-sm">Clear search and filters</Link>
            ) : can(ws, "members.invite") ? (
              <Link href={`/s/${setId}/admin/invites`} className="btn btn-primary btn-sm">Create an invite link</Link>
            ) : undefined
          }
        />
      ) : (
        <>
          {renderPeople(rows, subtitle)}

          {/* Desktop paging: Previous / Next with a readable position. */}
          {pages > 1 ? (
            <nav aria-label="Pages" className="mt-5 hidden items-center justify-between gap-3 sm:flex">
              <p className="text-sm text-[var(--color-muted)]">
                Page <span className="tabular font-semibold text-[var(--color-ink)]">{page.toLocaleString()}</span> of {approx(pages)}
              </p>
              <div className="flex gap-2">
                {page > 1 ? (
                  <Link href={withParams(path, spRecord, { page: page - 1 > 1 ? page - 1 : null, more: null })} className="btn btn-quiet btn-sm">← Previous</Link>
                ) : <span className="btn btn-quiet btn-sm pointer-events-none opacity-40" aria-disabled="true">← Previous</span>}
                {page < pages ? (
                  <Link href={withParams(path, spRecord, { page: page + 1, more: null })} className="btn btn-quiet btn-sm">Next →</Link>
                ) : <span className="btn btn-quiet btn-sm pointer-events-none opacity-40" aria-disabled="true">Next →</span>}
              </div>
            </nav>
          ) : null}

          {/* Phones: add the next batch in place. */}
          <div className="mt-4 text-center sm:hidden">
            {canMore ? (
              <Link href={withParams(path, spRecord, { more: more + 1 })} scroll={false} className="btn btn-quiet w-full">
                Show more
              </Link>
            ) : null}
            <p className="mt-2 text-xs text-[var(--color-subtle)]">
              Showing {shown.toLocaleString()} of {approx(total)}
            </p>
          </div>
        </>
      )}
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
