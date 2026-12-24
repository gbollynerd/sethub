import { cache } from "react";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { REQUESTED_PATH_HEADER } from "@/lib/requested-path";
import { safeNext } from "@/lib/safe-redirect";
import { createClient } from "@/lib/supabase/server";
import { resolveSetLogo } from "@/lib/set-logo";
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
  /** Not a real membership (NO_MEMBERSHIP) when `visiting`. */
  membershipId: string;
  /** A SetHub admin looking after a set they haven't joined. Members never see them. */
  visiting: boolean;
  isOwner: boolean;
  permissions: string[];
  /** Departments the viewer belongs to inside this set. */
  myDepartments: SetDepartment[];
  /** All departments visible in this set. */
  departments: SetDepartment[];
  primaryDepartmentId: string | null;
  departmentAdminIds: string[];
}

/** Stands in for a membership id while a SetHub admin visits a set. Matches no rows. */
export const NO_MEMBERSHIP = "00000000-0000-0000-0000-000000000000";

export type SessionUser = { id: string; email: string | null; last_sign_in_at: string | null };

/**
 * The signed-in person, from their session token. The token's signature is
 * checked on this server against SetHub's public signing key (fetched once and
 * kept in memory), so this no longer waits on a round trip to Supabase Auth on
 * every page.
 */
export const getUser = cache(async (): Promise<SessionUser | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (error || !claims?.sub) return null;
  // amr lists how and when this session signed in; the latest is the sign-in time.
  const amr = (claims.amr as Array<{ timestamp?: number }> | undefined) ?? [];
  const signedInAt = amr.reduce((t, a) => Math.max(t, a.timestamp ?? 0), 0);
  return {
    id: claims.sub,
    email: (claims.email as string | undefined) ?? null,
    last_sign_in_at: signedInAt ? new Date(signedInAt * 1000).toISOString() : null,
  };
});

export const getCommunities = cache(async (): Promise<Community[]> => {
  const supabase = await createClient();
  const { data } = await supabase.rpc("my_communities");
  return (data ?? []) as Community[];
});

/** Where the viewer stands in a set they already belong to, or have asked to join. */
export type MyMembershipStatus = "active" | "pending" | "suspended";

/**
 * The viewer's sets by id, so joining never asks for details they have already
 * given. Unlike getCommunities this includes sets they are suspended from.
 */
export const getMyMemberships = cache(async (): Promise<Record<string, MyMembershipStatus>> => {
  const user = await getUser();
  if (!user) return {};
  const supabase = await createClient();
  const { data } = await supabase
    .from("set_memberships")
    .select("set_id, status")
    .eq("user_id", user.id)
    .in("status", ["active", "pending", "suspended"]);
  return Object.fromEntries((data ?? []).map((m) => [m.set_id as string, m.status as MyMembershipStatus]));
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

  // Everything in one round: membership checks happen on the results below,
  // and row-level security keeps these queries to what the viewer may see.
  const [{ data: profile }, communities, { data: set }, { data: departments }, { data: myDepartmentRows }, { data: permissions }] =
    await Promise.all([
      supabase
        .from("profiles")
        .select("id, first_name, last_name, display_name, avatar_url, onboarded_at")
        .eq("id", user.id)
        .maybeSingle(),
      getCommunities(),
      supabase
        .from("sets")
        .select(
          `id, name, slug, graduation_year, currency, departments_enabled, department_required,
           join_policy, owner_id, logo_url, logo_choice, cover_url, motto, member_count, status, verified_at, settings,
           institution:institutions ( id, name, short_name, type, logo_url, city, state,
             has_houses, has_hostels, has_departments, has_prefects )`,
        )
        .eq("id", setId)
        .maybeSingle(),
      supabase
        .from("set_departments")
        .select(
          "id, set_id, name, slug, short_name, description, color, member_count, join_policy, is_visible_to_set, faculty_id",
        )
        .eq("set_id", setId)
        .is("archived_at", null)
        .order("name"),
      // My departments in this set, found through my membership row.
      supabase
        .from("department_memberships")
        .select("department_id, role, is_primary, status, set_memberships!inner(set_id, user_id)")
        .eq("set_memberships.set_id", setId)
        .eq("set_memberships.user_id", user.id)
        .eq("status", "active"),
      supabase.rpc("effective_permissions", { p_set: setId }),
    ]);

  let membership = communities.find((c) => c.set_id === setId);
  // A SetHub admin opens any set without joining it. Outsiders get no
  // permissions here, so anyone with some and no membership is an admin.
  const visiting = !membership && Boolean(set) && ((permissions as string[] | null) ?? []).length > 0;
  if (visiting) {
    const s = set as unknown as Workspace["set"];
    membership = {
      membership_id: NO_MEMBERSHIP, set_id: setId, set_name: s.name, set_slug: s.slug, graduation_year: s.graduation_year,
      institution_id: s.institution.id, institution_name: s.institution.name, institution_short: s.institution.short_name ?? s.institution.name,
      institution_type: s.institution.type, logo_url: resolveSetLogo(s.logo_choice, s.logo_url, s.institution.logo_url), member_count: s.member_count,
      status: "active", is_owner: false, departments_enabled: s.departments_enabled, department_id: null, department_name: null,
      unread_count: 0, outstanding: 0,
    } as Community;
    await supabase.rpc("platform_opened_set", { p_set: setId });
  }
  // Not in this set yet (e.g. opened a shared link): offer to join, then return to the link.
  if (!membership) redirect(`/app/join/${setId}?next=${encodeURIComponent(asked)}`);
  if (membership.status === "pending") redirect(`/app/pending/${setId}`);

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
    communities: visiting ? [membership, ...communities] : communities,
    visiting,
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
