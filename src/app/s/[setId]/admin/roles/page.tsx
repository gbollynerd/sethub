import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { can, getWorkspace } from "@/lib/workspace";
import { Avatar, Badge, Card, EmptyState, PageHeader, SectionHeader } from "@/components/ui";
import { FilterList } from "@/components/admin/filter-list";
import { IconShield } from "@/components/icons";
import { first } from "@/lib/rows";
import { NewRoleForm, RoleEditor, RoleOrder } from "@/components/admin/role-editor";
import { whiteTextFill } from "@/lib/format";

export const metadata = { title: "Roles & permissions" };
export const dynamic = "force-dynamic";

export default async function RolesPage({ params }: { params: Promise<{ setId: string }> }) {
  const { setId } = await params;
  const ws = await getWorkspace(setId);
  const supabase = await createClient();

  if (!can(ws, "roles.manage") && !can(ws, "roles.assign")) redirect(`/s/${setId}`);

  const canManage = can(ws, "roles.manage");

  const [{ data: roles }, { data: permissions }, { data: holders }, { data: positions }] = await Promise.all([
    supabase
      .from("set_roles")
      .select("id, key, name, description, color, permissions, is_system, is_owner_role, rank, department_id, set_departments ( name )")
      .eq("set_id", setId)
      .order("rank"),
    supabase.from("permissions").select("key, category, label, dept_scoped, sort_order").order("sort_order"),
    supabase
      .from("member_roles")
      .select(
        "id, role_id, status, set_memberships!inner ( id, set_id, status, profiles!set_memberships_user_id_fkey ( display_name, avatar_url ) )",
      )
      .eq("status", "accepted")
      .eq("set_memberships.set_id", setId)
      .eq("set_memberships.status", "active")
      .limit(1000),
    supabase
      .from("exco_positions")
      .select("name, default_role_id")
      .eq("set_id", setId)
      .is("archived_at", null),
  ]);

  const positionsByRole = new Map<string, string[]>();
  for (const p of positions ?? []) {
    if (!p.default_role_id) continue;
    positionsByRole.set(p.default_role_id, [...(positionsByRole.get(p.default_role_id) ?? []), p.name]);
  }
  const catalogue = (permissions ?? []).map((p) => ({ key: p.key as string, category: p.category as string, label: p.label as string }));

  const byRole = new Map<string, Array<{ id: string; name: string; avatar: string | null; membershipId: string }>>();
  for (const h of holders ?? []) {
    const sm = first(h.set_memberships) as { id: string; profiles: unknown } | null;
    const p = first(sm?.profiles as { display_name: string | null; avatar_url: string | null }) as
      | { display_name: string | null; avatar_url: string | null }
      | null;
    const key = h.role_id as string;
    byRole.set(key, [
      ...(byRole.get(key) ?? []),
      { id: h.id as string, name: p?.display_name ?? "Member", avatar: p?.avatar_url ?? null, membershipId: sm?.id ?? "" },
    ]);
  }

  const categories = Array.from(new Set((permissions ?? []).map((p) => p.category)));
  const setRoles = (roles ?? []).filter((r) => !r.department_id);
  const deptRoles = (roles ?? []).filter((r) => r.department_id);
  const deptMap = new Map<string, { name: string; holders: number; roles: Array<{ id: string; name: string; perms: number; holders: number }> }>();
  for (const r of deptRoles) {
    const name = (first(r.set_departments) as { name: string } | null)?.name ?? "Department";
    const n = byRole.get(r.id as string)?.length ?? 0;
    const g = deptMap.get(name) ?? { name, holders: 0, roles: [] };
    g.roles.push({ id: r.id as string, name: r.name as string, perms: (r.permissions as string[]).length, holders: n });
    g.holders += n;
    deptMap.set(name, g);
  }
  const deptGroups = [...deptMap.values()].sort((a, b) => a.name.localeCompare(b.name));

  return (
    <div className="mx-auto max-w-[76rem]">
      <PageHeader
        eyebrow={ws.set.name}
        title="Roles & permissions"
        description="Each role is a bundle of permissions. EXCO positions are linked to their matching role, so appointing someone Treasurer gives them the Treasurer permissions automatically. Edit any role to change what its holders can do."
      />

      {canManage ? (
        <div className="mb-6">
          <NewRoleForm setId={setId} catalogue={catalogue} />
        </div>
      ) : null}

      {canManage ? (
        <RoleOrder
          roles={setRoles
            .filter((r) => !r.is_owner_role)
            .map((r) => ({ id: r.id as string, name: r.name as string, color: (r.color as string | null) ?? null }))}
        />
      ) : null}

      <Card className="mb-6 !bg-[var(--color-surface-2)]">
        <div className="grid gap-4 sm:grid-cols-3">
          {[
            { t: "Owner", d: "Exactly one person. Full control, and the only one who can transfer ownership." },
            { t: "EXCO", d: "Elected or appointed officers. An EXCO position grants permissions only through its linked role." },
            { t: "Roles", d: "Sets of permissions that control what someone can do. A member can have several." },
          ].map((x) => (
            <div key={x.t}>
              <p className="flex items-center gap-2 font-display text-sm font-semibold">
                <IconShield size={15} className="text-[var(--color-brand-dark)]" /> {x.t}
              </p>
              <p className="mt-1 text-sm leading-relaxed text-[var(--color-muted)]">{x.d}</p>
            </div>
          ))}
        </div>
      </Card>

      <section className="mb-9">
        <SectionHeader title="Set-wide roles" hint="Apply everywhere in this community" />
        {setRoles.length === 0 ? (
          <EmptyState icon="shield" title="No roles defined" />
        ) : (
          <div className="stagger grid gap-3 lg:grid-cols-2">
            {setRoles.map((r) => {
              const people = byRole.get(r.id) ?? [];
              return (
                <article key={r.id} className="card p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <span
                        className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-[var(--radius-sm)] text-white"
                        style={{ background: whiteTextFill(r.color) }}
                      >
                        <IconShield size={17} />
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-display text-[0.98rem] font-semibold">{r.name}</h3>
                          {r.is_owner_role ? <Badge tone="brand">Owner</Badge> : null}
                          {r.is_system ? <Badge>Template</Badge> : <Badge tone="plum">Custom</Badge>}
                        </div>
                        {r.description ? (
                          <p className="mt-1 text-sm text-[var(--color-muted)]">{r.description}</p>
                        ) : null}
                      </div>
                    </div>
                    <Badge>{r.permissions.length} perms</Badge>
                  </div>

                  {positionsByRole.get(r.id)?.length ? (
                    <p className="mt-2 text-xs text-[var(--color-brand-dark)]">
                      Granted automatically to the EXCO {positionsByRole.get(r.id)!.join(", ")}
                    </p>
                  ) : null}

                  {people.length ? (
                    <div className="mt-4 flex flex-wrap items-center gap-1.5">
                      {people.slice(0, 6).map((p) => (
                        <Link key={p.id} href={`/s/${setId}/people/${p.membershipId}`} title={p.name} aria-label={p.name}>
                          <Avatar name={p.name} src={p.avatar} size={28} ring />
                        </Link>
                      ))}
                      {people.length > 6 ? (
                        <span className="chip px-2">+{people.length - 6}</span>
                      ) : null}
                    </div>
                  ) : (
                    <p className="mt-4 text-xs text-[var(--color-subtle)]">Nobody holds this role yet.</p>
                  )}

                  <div className="mt-4 flex flex-wrap gap-1.5 border-t border-[var(--color-line)] pt-4">
                    {r.permissions.slice(0, 6).map((p: string) => (
                      <span key={p} className="chip px-2 py-0.5 text-[0.64rem]">
                        {(permissions ?? []).find((x) => x.key === p)?.label ?? p}
                      </span>
                    ))}
                    {r.permissions.length > 6 ? (
                      <span className="chip px-2 py-0.5 text-[0.64rem]">
                        +{r.permissions.length - 6} more
                      </span>
                    ) : null}
                  </div>

                  {canManage ? (
                    <RoleEditor
                      setId={setId}
                      catalogue={catalogue}
                      role={{
                        id: r.id,
                        key: r.key,
                        name: r.name,
                        description: r.description,
                        permissions: r.permissions,
                        is_owner_role: r.is_owner_role,
                        holders: people.length,
                      }}
                    />
                  ) : null}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {deptRoles.length ? (
        <section className="mb-9">
          <SectionHeader title="Department roles" hint={`${deptGroups.length} departments · only apply inside their own department`} />
          <FilterList placeholder="Find a department" targetId="dept-roles" />
          <div id="dept-roles" className="card divide-y divide-[var(--color-line)] overflow-hidden p-0">
            {deptGroups.map((g) => (
              <details key={g.name} data-filter={g.name.toLowerCase()} className="group">
                <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-4 py-2.5 text-sm hover:bg-[var(--color-surface-2)]">
                  <span className="min-w-0 truncate font-semibold">{g.name}</span>
                  <span className="shrink-0 text-xs text-[var(--color-subtle)]">
                    {g.roles.length} {g.roles.length === 1 ? "role" : "roles"} · {g.holders} {g.holders === 1 ? "holder" : "holders"}
                  </span>
                </summary>
                <ul className="space-y-1 px-4 pb-3 text-sm">
                  {g.roles.map((r) => (
                    <li key={r.id} className="flex items-center justify-between gap-3">
                      <span className="truncate">{r.name}</span>
                      <span className="shrink-0 text-xs text-[var(--color-subtle)]">{r.perms} permissions · {r.holders} holding</span>
                    </li>
                  ))}
                </ul>
              </details>
            ))}
          </div>
        </section>
      ) : null}

      <section>
        <SectionHeader
          title="Permission catalogue"
          hint="Every permission available, grouped by area"
        />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {categories.map((cat) => (
            <Card key={cat} className="!p-4">
              <p className="t-eyebrow mb-2.5">{cat}</p>
              <ul className="space-y-1.5">
                {(permissions ?? [])
                  .filter((p) => p.category === cat)
                  .map((p) => (
                    <li key={p.key} className="flex items-start gap-2 text-sm">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--color-brand)]" />
                      <span className="min-w-0">
                        <span className="block leading-snug">{p.label}</span>
                        {p.dept_scoped ? (
                          <span className="text-[0.66rem] text-[var(--color-subtle)]">
                            can be granted per department
                          </span>
                        ) : null}
                      </span>
                    </li>
                  ))}
              </ul>
            </Card>
          ))}
        </div>
      </section>
    </div>
  );
}
