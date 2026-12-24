import { LIMITS } from "@/lib/text-limits";
import { plural } from "@/lib/format";
import { ensureSaved } from "@/lib/form-errors";
import Link from "next/link";
import { Pagination } from "@/components/pagination";
import { readPaging } from "@/lib/paging";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { can, getWorkspace } from "@/lib/workspace";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui";
import { Alert } from "@/components/forms";
import { IconDepartment, IconPlus } from "@/components/icons";
import { LiveSearch, LiveSelect } from "@/components/filters";
import { JoinDepartmentButton } from "@/components/departments/join-department-button";
import { slugify } from "@/lib/slug";

export const metadata = { title: "Departments" };
export const dynamic = "force-dynamic";

export default async function DepartmentsPage({
  params,
  searchParams,
}: {
  params: Promise<{ setId: string }>;
  searchParams: Promise<{ q?: string; faculty?: string; left?: string; page?: string }>;
}) {
  const { setId } = await params;
  const sp = await searchParams;
  const ws = await getWorkspace(setId);
  const supabase = await createClient();

  const myIds = new Set(ws.myDepartments.map((d) => d.id));
  const canCreate = can(ws, "departments.create");

  const { data: faculties } = await supabase
    .from("institution_faculties")
    .select("id, name")
    .eq("institution_id", ws.set.institution.id)
    .order("sort_order");

  const facultyName = new Map((faculties ?? []).map((f) => [f.id, f.name]));

  const departments = ws.departments.filter((d) => {
    if (sp.faculty && d.faculty_id !== sp.faculty) return false;
    if (sp.q && !d.name.toLowerCase().includes(sp.q.toLowerCase())) return false;
    return true;
  });
  // Big universities have dozens of departments: show them a page at a time.
  const pg = readPaging(sp, { allowed: [24], defaultPer: 24 });
  const shown = departments.slice(pg.from, pg.to + 1);

  async function createDepartment(formData: FormData) {
    "use server";
    const supabase = await createClient();
    const workspace = await getWorkspace(setId);
    if (!can(workspace, "departments.create")) return;

    const name = String(formData.get("name") ?? "").trim();
    if (!name) return;

    ensureSaved(await supabase.from("set_departments").insert({
      set_id: setId,
      name,
      slug: slugify(name),
      description: String(formData.get("description") ?? "").trim() || null,
      created_by: workspace.userId,
    }), `/s/${setId}/departments`);

    redirect(`/s/${setId}/departments`);
  }

  return (
    <div className="mx-auto max-w-[76rem]">
      <PageHeader
        eyebrow={ws.set.name}
        title="Departments"
        description="Each department has its own channels, announcements, events and dues. The set-wide space is shared by everyone."
      />

      {sp.left ? (
        <div className="mb-5">
          <Alert tone="success">You left {String(sp.left).slice(0, 80)}. You can join again from its page if it&rsquo;s open.</Alert>
        </div>
      ) : null}

      {!ws.set.departments_enabled ? (
        <EmptyState
          icon="department"
          title={can(ws, "settings.manage") ? "Departments are switched off for this set" : "Your set doesn't use departments"}
          description={can(ws, "settings.manage") ? "You can turn on departments in set settings." : "Everything is shared with the whole set."}
          action={
            can(ws, "settings.manage") ? (
              <Link href={`/s/${setId}/settings`} className="btn btn-primary btn-sm">Open set settings</Link>
            ) : undefined
          }
        />
      ) : (
        <>
          <div className={`mb-5 grid gap-3 ${ws.departmentAdminIds.length ? "sm:grid-cols-3" : "grid-cols-2"}`}>
            <Card className="!p-4">
              <p className="text-[0.7rem] font-semibold uppercase tracking-[0.1em] text-[var(--color-subtle)]">
                Departments
              </p>
              <p className="tabular mt-1.5 font-display text-2xl font-semibold">{ws.departments.length}</p>
            </Card>
            <Card className="!p-4">
              <p className="text-[0.7rem] font-semibold uppercase tracking-[0.1em] text-[var(--color-subtle)]">
                You belong to
              </p>
              <p className="tabular mt-1.5 font-display text-2xl font-semibold">{ws.myDepartments.length}</p>
            </Card>
            {ws.departmentAdminIds.length ? (
              <Card className="!p-4">
                <p className="text-[0.7rem] font-semibold uppercase tracking-[0.1em] text-[var(--color-subtle)]">
                  You administer
                </p>
                <p className="tabular mt-1.5 font-display text-2xl font-semibold">{ws.departmentAdminIds.length}</p>
              </Card>
            ) : null}
          </div>

          {canCreate || ws.isOwner ? (
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-md)] bg-[var(--color-brand-soft)] px-4 py-3">
              <p className="text-sm text-[var(--color-brand-dark)]">
                Add departments from the school&apos;s list, or remove ones your class didn&apos;t have.
              </p>
              <Link href={`/s/${setId}/departments/manage`} className="btn btn-primary btn-sm">Manage departments</Link>
            </div>
          ) : null}

          <div className="card mb-5 flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
        <LiveSearch placeholder="Search departments…" className="flex-1" />
        {faculties?.length ? (
          <LiveSelect name="faculty" label="Faculty" allLabel="All faculties" className="sm:w-64" options={faculties.map((f) => ({ value: f.id, label: f.name }))} />
        ) : null}
      </div>

          {ws.myDepartments.length ? (
            <section className="mb-8">
              <h2 className="t-h3 mb-3">Your departments</h2>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {ws.myDepartments.map((d) => (
                  <Link
                    key={d.id}
                    href={`/s/${setId}/departments/${d.id}`}
                    className="card card-hover flex items-center gap-3.5 p-5"
                  >
                    <span
                      className="grid h-11 w-11 shrink-0 place-items-center rounded-[var(--radius-md)] text-white"
                      style={{ background: d.color ?? "var(--color-brand)" }}
                    >
                      <IconDepartment size={20} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-display text-[0.98rem] font-semibold">{d.name}</p>
                      <p className="text-sm text-[var(--color-muted)]">{plural(d.member_count, "member")}</p>
                    </div>
                    {ws.departmentAdminIds.includes(d.id) ? <Badge tone="plum" icon="shield">Admin</Badge> : null}
                  </Link>
                ))}
              </div>
            </section>
          ) : null}

          <section>
            <h2 className="t-h3 mb-3">
              {ws.myDepartments.length ? "All departments in this set" : "Choose your department"}
            </h2>
            {departments.length === 0 ? (
              <EmptyState
                icon="department"
                title="No departments match"
                description="Try a different search, or ask an administrator to add the department."
              />
            ) : (
              <div className="stagger grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {shown.map((d) => {
                  const mine = myIds.has(d.id);
                  return (
                    <article key={d.id} className="card flex flex-col p-5">
                      <div className="flex items-start gap-3.5">
                        <span
                          className="grid h-11 w-11 shrink-0 place-items-center rounded-[var(--radius-md)] font-display text-sm font-semibold text-white"
                          style={{ background: d.color ?? "var(--color-brand)" }}
                        >
                          {d.name.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase()}
                        </span>
                        <div className="min-w-0 flex-1">
                          <h3 className="truncate font-display text-[0.98rem] font-semibold leading-snug">
                            {d.name}
                          </h3>
                          <p className="truncate text-sm text-[var(--color-muted)]">
                            {d.faculty_id ? facultyName.get(d.faculty_id) ?? "Department" : "Department"}
                          </p>
                        </div>
                      </div>

                      {d.description ? (
                        <p className="mt-3 line-clamp-2 flex-1 text-sm text-[var(--color-muted)]">{d.description}</p>
                      ) : <div className="flex-1" />}

                      <div className="mt-3.5 flex flex-wrap gap-1.5">
                        <Badge icon="people">{plural(d.member_count, "member")}</Badge>
                        {d.join_policy === "open" ? (
                          <Badge tone="positive">Open to join</Badge>
                        ) : (
                          <Badge tone="caution" icon="lock">Approval required</Badge>
                        )}
                      </div>

                      <div className="mt-4 border-t border-[var(--color-line)] pt-4">
                        {mine || ws.visiting ? (
                          <Link href={`/s/${setId}/departments/${d.id}`} className="btn btn-soft btn-sm w-full">
                            Open community
                          </Link>
                        ) : (
                          <JoinDepartmentButton departmentId={d.id} setId={setId} name={d.name} />
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
            <Pagination path={`/s/${setId}/departments`} searchParams={sp as Record<string, string | undefined>} page={pg.page} per={pg.per} total={departments.length} noun="departments" />
          </section>

          {canCreate ? (
            <section id="add" className="mt-10 scroll-mt-20">
              <h2 className="t-h3 mb-1">Add a department</h2>
              <p className="mb-4 text-sm text-[var(--color-muted)]">
                Creating one automatically sets up its private channels and department roles.
              </p>
              <form action={createDepartment} className="card flex flex-col gap-3 p-5 sm:flex-row sm:items-end">
                <div className="min-w-0 flex-1">
                  <label className="field-label" htmlFor="name">Department name</label>
                  <input id="name" name="name" required maxLength={LIMITS.line} className="field" placeholder="Computer Science" />
                </div>
                <div className="min-w-0 flex-1">
                  <label className="field-label" htmlFor="description">Short description</label>
                  <input id="description" name="description" maxLength={LIMITS.short} className="field" placeholder="Optional" />
                </div>
                <button className="btn btn-primary shrink-0">
                  <IconPlus size={16} /> Create
                </button>
              </form>
            </section>
          ) : null}
        </>
      )}
    </div>
  );
}
