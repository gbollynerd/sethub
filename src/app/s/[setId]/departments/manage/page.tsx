import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { can, getWorkspace } from "@/lib/workspace";
import { Card, EmptyState, PageHeader, SectionHeader } from "@/components/ui";
import { Alert, ConfirmForm, SubmitButton } from "@/components/forms";
import { CheckAll } from "@/components/departments/check-all";
import { plural } from "@/lib/format";
import { slugify } from "@/lib/slug";

export const metadata = { title: "Manage departments" };
export const dynamic = "force-dynamic";

type Catalogue = { id: string; name: string; faculty_id: string | null };
type SetDept = {
  id: string;
  name: string;
  member_count: number;
  institution_department_id: string | null;
  archived_at: string | null;
};

const back = (setId: string, msg: string, key: "done" | "error" = "done") =>
  `/s/${setId}/departments/manage?${key}=${encodeURIComponent(msg)}`;

/**
 * Set admins shape the set's department list: add from the school's own
 * list, remove ones the class never had, and bring back removed ones.
 * Removing archives the department — its channels and records stay.
 */
export default async function ManageDepartmentsPage({
  params,
  searchParams,
}: {
  params: Promise<{ setId: string }>;
  searchParams: Promise<{ done?: string; error?: string }>;
}) {
  const { setId } = await params;
  const sp = await searchParams;
  const ws = await getWorkspace(setId);
  const allowed = ws.isOwner || can(ws, "departments.create");
  if (!allowed) {
    return (
      <EmptyState
        icon="lock"
        title="Only set administrators can manage departments"
        description="Ask the set owner or an administrator if a department is missing or wrong."
      />
    );
  }

  const supabase = await createClient();
  const institutionId = ws.set.institution.id;
  const [{ data: faculties }, { data: catalogue }, { data: setDepts }] = await Promise.all([
    supabase.from("institution_faculties").select("id, name, sort_order").eq("institution_id", institutionId).order("sort_order"),
    supabase.from("institution_departments").select("id, name, faculty_id, sort_order").eq("institution_id", institutionId).order("sort_order"),
    supabase
      .from("set_departments")
      .select("id, name, member_count, institution_department_id, archived_at")
      .eq("set_id", setId)
      .order("name"),
  ]);

  const all = (setDepts ?? []) as SetDept[];
  const active = all.filter((d) => !d.archived_at);
  const archived = all.filter((d) => d.archived_at);
  const linked = new Set(all.map((d) => d.institution_department_id).filter(Boolean) as string[]);
  const names = new Set(all.map((d) => d.name.toLowerCase()));
  const missing = ((catalogue ?? []) as Catalogue[]).filter((c) => !linked.has(c.id) && !names.has(c.name.toLowerCase()));
  const offList = active.filter((d) => !d.institution_department_id);
  const unusedOffList = offList.filter((d) => d.member_count === 0);
  const facultyGroups = (faculties ?? [])
    .map((f) => ({ id: f.id as string, name: f.name as string, items: missing.filter((m) => m.faculty_id === f.id) }))
    .filter((g) => g.items.length);
  const noFaculty = missing.filter((m) => !m.faculty_id);
  const schoolName = ws.set.institution.name;

  async function addFromList(formData: FormData) {
    "use server";
    const workspace = await getWorkspace(setId);
    if (!(workspace.isOwner || can(workspace, "departments.create"))) redirect(back(setId, "You can't add departments here.", "error"));
    const ids = formData.getAll("catalogue").map(String);
    if (!ids.length) redirect(back(setId, "Tick at least one department to add.", "error"));
    const supabase = await createClient();
    const { data: rows } = await supabase
      .from("institution_departments")
      .select("id, name, short_name, faculty_id, color")
      .in("id", ids)
      .eq("institution_id", workspace.set.institution.id);
    const { error } = await supabase.from("set_departments").insert(
      (rows ?? []).map((r) => ({
        set_id: setId,
        institution_department_id: r.id,
        faculty_id: r.faculty_id,
        name: r.name,
        slug: slugify(r.short_name ?? r.name),
        short_name: r.short_name,
        color: r.color ?? "#0898A0",
        created_by: workspace.userId,
      })),
    );
    if (error) redirect(back(setId, error.message, "error"));
    redirect(back(setId, `Added ${plural(rows?.length ?? 0, "department")}.`));
  }

  async function archive(formData: FormData) {
    "use server";
    const workspace = await getWorkspace(setId);
    if (!(workspace.isOwner || can(workspace, "departments.create"))) redirect(back(setId, "You can't remove departments here.", "error"));
    const ids = formData.getAll("dept").map(String);
    if (!ids.length) redirect(back(setId, "Tick at least one department to remove.", "error"));
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("set_departments")
      .update({ archived_at: new Date().toISOString() })
      .in("id", ids)
      .eq("set_id", setId)
      .select("id");
    if (error) redirect(back(setId, error.message, "error"));
    redirect(back(setId, `Removed ${plural(data?.length ?? 0, "department")}. You can bring them back below.`));
  }

  async function restore(formData: FormData) {
    "use server";
    const workspace = await getWorkspace(setId);
    if (!(workspace.isOwner || can(workspace, "departments.create"))) redirect(back(setId, "You can't restore departments here.", "error"));
    const id = String(formData.get("dept") ?? "");
    const supabase = await createClient();
    const { error } = await supabase.from("set_departments").update({ archived_at: null }).eq("id", id).eq("set_id", setId);
    if (error) redirect(back(setId, error.message, "error"));
    redirect(back(setId, "Department restored."));
  }

  const checkbox = "h-4 w-4 shrink-0";

  return (
    <div className="mx-auto max-w-[76rem]">
      <Link href={`/s/${setId}/departments`} className="btn btn-quiet btn-sm mb-4">← Departments</Link>
      <PageHeader
        eyebrow={ws.set.name}
        title="Manage departments"
        description={`Start from ${schoolName}'s own list, then add, rename or remove to match your class. Removing a department hides it from lists and sign-up; its channels and records are kept and you can bring it back.`}
      />

      <div className="space-y-6">
        <p className="text-sm text-[var(--color-muted)] sm:hidden">
          Removing a department hides it from lists and sign-up. Its channels and records are kept, and you can bring it back.
        </p>
        {sp.done ? <Alert tone="success">{sp.done}</Alert> : null}
        {sp.error ? <Alert tone="error">{sp.error}</Alert> : null}

        <Card>
          <SectionHeader
            title="Add from the school's list"
            hint={missing.length ? `${schoolName} · ${plural(missing.length, "department")} not in your set yet` : schoolName}
          />
          {!missing.length ? (
            <p className="text-sm text-[var(--color-muted)]">
              Every department on the school&apos;s list is already in your set. Missing one?{" "}
              <Link href={`/s/${setId}/departments#add`} className="font-semibold text-[var(--color-brand-dark)]">Add it by name</Link>.
            </p>
          ) : (
            <form action={addFromList}>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <CheckAll name="catalogue" />
                <SubmitButton className="btn btn-primary btn-sm" pendingLabel="Adding…">Add selected</SubmitButton>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {[...facultyGroups, ...(noFaculty.length ? [{ id: "none", name: "Other", items: noFaculty }] : [])].map((g) => (
                  <fieldset key={g.id} className="rounded-[var(--radius-md)] border border-[var(--color-line)] p-3">
                    <legend className="px-1 text-xs font-semibold uppercase tracking-[0.08em] text-[var(--color-subtle)]">{g.name}</legend>
                    <ul className="space-y-1.5">
                      {g.items.map((c) => (
                        <li key={c.id}>
                          <label className="flex min-h-8 cursor-pointer items-center gap-2.5 text-sm">
                            <input type="checkbox" name="catalogue" value={c.id} className={checkbox} />
                            {c.name}
                          </label>
                        </li>
                      ))}
                    </ul>
                  </fieldset>
                ))}
              </div>
            </form>
          )}
        </Card>

        <Card>
          <SectionHeader
            title="Not on the school's list"
            hint={offList.length ? `${plural(offList.length, "department")} · ${unusedOffList.length} with no members` : undefined}
          />
          {!offList.length ? (
            <p className="text-sm text-[var(--color-muted)]">Every department in your set matches the school&apos;s list.</p>
          ) : (
            <ConfirmForm
              action={archive}
              confirm={{
                title: "Remove the selected departments?",
                message: "They disappear from lists and sign-up. Members who chose one keep it on their profile, and everything posted in them is kept. You can bring them back.",
                confirmLabel: "Remove departments",
                tone: "danger",
              }}
            >
              <p className="mb-3 text-sm text-[var(--color-muted)]">
                These were added by hand or came from the old general list. Keep the ones your class really had.
                Departments with no members are ticked for you.
              </p>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <CheckAll name="dept" />
                <SubmitButton className="btn btn-ghost btn-sm text-[var(--color-critical-ink)]" pendingLabel="Removing…">Remove selected</SubmitButton>
              </div>
              <ul className="grid gap-x-6 gap-y-1.5 sm:grid-cols-2 lg:grid-cols-3">
                {offList.map((d) => (
                  <li key={d.id}>
                    <label className="flex min-h-8 cursor-pointer items-center gap-2.5 text-sm">
                      <input type="checkbox" name="dept" value={d.id} defaultChecked={d.member_count === 0} className={checkbox} />
                      <span className="min-w-0 flex-1 truncate">{d.name}</span>
                      {d.member_count ? <span className="text-xs text-[var(--color-subtle)]">{plural(d.member_count, "member")}</span> : null}
                    </label>
                  </li>
                ))}
              </ul>
            </ConfirmForm>
          )}
        </Card>

        <Card>
          <SectionHeader title="Removed departments" hint={archived.length ? `${archived.length}` : undefined} />
          {!archived.length ? (
            <p className="text-sm text-[var(--color-muted)]">Nothing removed.</p>
          ) : (
            <ul className="divide-y divide-[var(--color-line)]">
              {archived.map((d) => (
                <li key={d.id} className="flex items-center justify-between gap-3 py-2.5">
                  <span className="min-w-0 truncate text-sm">
                    {d.name}
                    {d.member_count ? <span className="ml-2 text-xs text-[var(--color-subtle)]">{plural(d.member_count, "member")}</span> : null}
                  </span>
                  <form action={restore}>
                    <input type="hidden" name="dept" value={d.id} />
                    <SubmitButton className="btn btn-ghost btn-sm" pendingLabel="Restoring…">Restore</SubmitButton>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <p className="text-sm text-[var(--color-muted)]">
          {plural(active.length, "department")} in the set now. To rename a department or change who can join, open it and go to its settings.
        </p>
      </div>
    </div>
  );
}
