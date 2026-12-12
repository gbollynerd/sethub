import { cache } from "react";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { REQUESTED_PATH_HEADER } from "@/lib/requested-path";
import { safeNext } from "@/lib/safe-redirect";
import { createClient } from "@/lib/supabase/server";
import type { Community, SetDepartment } from "@/lib/types";

export interface Workspace {
  userId: string;
  email: string;
  profile: {
    id: string;
    first_name: string | null;
    last_name: string | null;
    display_name: string | null;
    avatar_url: string | null;
    onboarded_at: string | null;
  };
  communities: Community[];
  /** The set currently being viewed. */
  set: {
    id: string;
    name: string;
    slug: string;
    graduation_year: number;
    currency: string;
    departments_enabled: boolean;
    department_required: boolean;
    join_policy: string;
    owner_id: string | null;
    logo_url: string | null;
    /** Which logo the set shows: its own ('set') or its school's ('school'). */
    logo_choice: string | null;
    cover_url: string | null;
    motto: string | null;
    member_count: number;
    status: string;
    verified_at: string | null;
    settings: Record<string, unknown> | null;
    institution: {
      id: string;
      name: string;
      short_name: string | null;
      type: string;
      logo_url: string | null;
      city: string | null;
      state: string | null;
      has_houses: boolean;
      has_hostels: boolean;
      has_departments: boolean;
      has_prefects: boolean;
    };
  };
  membershipId: string;
  isOwner: boolean;
  permissions: string[];
  /** Departments the viewer belongs to inside this set. */
  myDepartments: SetDepartment[];
  /** All departments visible in this set. */
  departments: SetDepartment[];
  primaryDepartmentId: string | null;
  departmentAdminIds: string[];
}

export const getUser = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
});

export const getCommunities = cache(async (): Promise<Community[]> => {
  const supabase = await createClient();
  const { data } = await supabase.rpc("my_communities");
  return (data ?? []) as Community[];
});

export const getProfile = cache(async () => {
  const supabase = await createClient();
  const user = await getUser();
  if (!user) return null;
  const { data } = await supabase
    .from("profiles")
    .select("id, first_name, last_name, display_name, avatar_url, onboarded_at")
    .eq("id", user.id)
    .maybeSingle();
  return data;
});

/**
 * Loads everything a set-scoped page needs in one pass: identity, the active
 * workspace, the viewer's effective permissions inside it, and the department
 * sub-communities they can see. Redirects rather than throwing when the viewer
 * has no business being here.
 */
export const getWorkspace = cache(async (setId: string): Promise<Workspace> => {
  const supabase = await createClient();
  const user = await getUser();
  const asked = safeNext((await headers()).get(REQUESTED_PATH_HEADER), `/s/${setId}`);
  if (!user) redirect(`/login?next=${encodeURIComponent(asked)}`);

  const [{ data: profile }, communities] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, first_name, last_name, display_name, avatar_url, onboarded_at")
      .eq("id", user.id)
      .maybeSingle(),
    getCommunities(),
  ]);

  const membership = communities.find((c) => c.set_id === setId);
  // Not in this set yet (e.g. opened a shared link): offer to join, then return to the link.
  if (!membership) redirect(`/app/join/${setId}?next=${encodeURIComponent(asked)}`);
  if (membership.status === "pending") redirect(`/app/pending/${setId}`);

  const [{ data: set }, { data: departments }, { data: myDepartmentRows }, { data: permissions }] =
    await Promise.all([
      supabase
        .from("sets")
        .select(
          `id, name, slug, graduation_year, currency, departments_enabled, department_required,
           join_policy, owner_id, logo_url, logo_choice, cover_url, motto, member_count, status, verified_at, settings,
           institution:institutions ( id, name, short_name, type, logo_url, city, state,
             has_houses, has_hostels, has_departments, has_prefects )`,
        )
        .eq("id", setId)
        .single(),
      supabase
        .from("set_departments")
        .select(
          "id, set_id, name, slug, short_name, description, color, member_count, join_policy, is_visible_to_set, faculty_id",
        )
        .eq("set_id", setId)
        .is("archived_at", null)
        .order("name"),
      supabase
        .from("department_memberships")
        .select("department_id, role, is_primary, status")
        .eq("membership_id", membership.membership_id)
        .eq("status", "active"),
      supabase.rpc("effective_permissions", { p_set: setId }),
    ]);

  if (!set) redirect("/app");

  const myDeptIds = new Set((myDepartmentRows ?? []).map((d) => d.department_id as string));
  const allDepartments = (departments ?? []) as SetDepartment[];

  return {
    userId: user.id,
    email: user.email ?? "",
    profile: (profile ?? {
      id: user.id,
      first_name: null,
      last_name: null,
      display_name: null,
      avatar_url: null,
      onboarded_at: null,
    }) as Workspace["profile"],
    communities,
    set: set as unknown as Workspace["set"],
    membershipId: membership.membership_id,
    isOwner: membership.is_owner,
    permissions: (permissions as string[] | null) ?? [],
    departments: allDepartments,
    myDepartments: allDepartments.filter((d) => myDeptIds.has(d.id)),
    primaryDepartmentId:
      (myDepartmentRows ?? []).find((d) => d.is_primary)?.department_id ??
      membership.department_id ??
      null,
    departmentAdminIds: (myDepartmentRows ?? [])
      .filter((d) => d.role === "admin" || d.role === "coordinator")
      .map((d) => d.department_id as string),
  };
});

export function can(ws: Workspace, permission: string, departmentId?: string | null) {
  if (ws.isOwner) return true;
  if (ws.permissions.includes(permission)) return true;
  if (departmentId && ws.departmentAdminIds.includes(departmentId)) return true;
  return false;
}

/** True if the member holds any of these permissions (the owner holds them all). */
export function canAny(ws: Workspace, permissions: string[], departmentId?: string | null) {
  return permissions.some((p) => can(ws, p, departmentId));
}

/**
 * Who may open the set's finance admin pages (dues list, payments, expenses,
 * reports): finance officers, plus anyone given read-only "View finances"
 * (e.g. the president or an auditor). Everyone else uses Dues & payments.
 */
export const FINANCE_ADMIN_PERMS = [
  "finance.view",
  "finance.dues_manage",
  "finance.payments_confirm",
  "finance.expenses_record",
  "finance.expenses_approve",
  "finance.statements",
  "finance.export",
];

export function isAdmin(ws: Workspace) {
  return ws.isOwner || ws.permissions.length > 1 || ws.departmentAdminIds.length > 0;
}

/**
 * Feed items (calendar, dashboard) store the admin link for a due. Members
 * can't open admin finance pages, so send them to their own dues instead of
 * a silent redirect.
 */
export function viewerHref(ws: Workspace, href: string | null): string | null {
  if (!href) return href;
  if (/\/finances\/(dues|payments|reports|expenses)(\/|$|\?)/.test(href) && !canAny(ws, FINANCE_ADMIN_PERMS)) {
    return href.replace(/\/finances\/.*$/, "/finances/my-dues");
  }
  return href;
}
