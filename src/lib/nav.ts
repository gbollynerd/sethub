import type { IconName } from "@/components/icons";

/**
 * What a menu badge counts. "unread" is unread chat channels; "dues" is 1 when
 * you owe; "pending" is members waiting for approval; the rest are things that
 * want your response (open polls/quizzes you haven't done, elections you
 * haven't voted in, events awaiting your RSVP, birthdays today, and items in
 * the settings queues).
 */
export type BadgeKey =
  | "unread" | "dues" | "pending" | "settings" | "platform"
  | "community" | "polls" | "quizzes" | "excos" | "elections"
  | "events" | "birthdays";
export type NavCounts = Partial<Record<BadgeKey, number>>;
export const badgeOf = (counts: NavCounts, key?: BadgeKey) => (key ? counts[key] ?? 0 : 0);

export interface NavItem {
  label: string;
  href: string;
  icon: IconName;
  /** Permission required to see the item at all. */
  permission?: string;
  badge?: BadgeKey;
  children?: NavChild[];
  /** Distinct name where the label alone would be ambiguous (phone tiles, screen readers). */
  altLabel?: string;
  /** Open on the first sub-link the viewer may see; hide the item if none. */
  hrefFromFirstChild?: boolean;
}

export interface NavChild {
  label: string;
  href: string;
  /** Heading shown above this link when it differs from the previous link's. */
  group?: string;
  /** Hide the link unless the viewer has this permission (or any of these). */
  permission?: string | string[];
  badge?: BadgeKey;
}

/** Sub-links the viewer may see (permission-gated ones dropped). */
export function visibleChildren(children: NavChild[] | undefined, permissions: string[] = []) {
  return (children ?? []).filter((c) => {
    if (!c.permission) return true;
    const need = Array.isArray(c.permission) ? c.permission : [c.permission];
    return need.some((p) => permissions.includes(p));
  });
}

/**
 * The menu link that best matches the current page: an exact match, else the
 * longest link the path sits under. /finances/dues/123 picks "Dues & levies"
 * (under Finances), not "Set overview". The set home only matches exactly.
 */
export function bestMatch(sections: NavSection[], pathname: string, setHome: string): string | null {
  let best: string | null = null;
  const consider = (href: string) => {
    const hit = pathname === href || (href !== setHome && pathname.startsWith(href + "/"));
    if (hit && (!best || href.length > best.length)) best = href;
  };
  for (const s of sections) {
    for (const item of s.items) {
      consider(item.href);
      for (const c of item.children ?? []) consider(c.href);
    }
  }
  return best;
}

export interface NavSection {
  title?: string;
  items: NavItem[];
}

export const VISITING = "platform.visiting";

export function navigation(
  setId: string,
  /** `permissions` may include VISITING: a SetHub admin who has no profile in this set. */
  opts: { departments?: boolean; permissions?: string[] } = {},
): NavSection[] {
  const base = `/s/${setId}`;
  const showDepartments = opts.departments ?? true;
  const sections: NavSection[] = [
    {
      items: [
        { label: "Dashboard", href: base, icon: "dashboard" },
        { label: "People", href: `${base}/people`, icon: "people" },
        { label: "Chat", href: `${base}/chat`, icon: "chat", badge: "unread" },
        { label: "Departments", href: `${base}/departments`, icon: "department" },
      ],
    },
    {
      title: "Life of the set",
      items: [
        {
          label: "Events",
          href: `${base}/events`,
          icon: "calendar",
          badge: "events",
          children: [
            { label: "All events", href: `${base}/events`, badge: "events" },
            { label: "Calendar", href: `${base}/calendar` },
          ],
        },
        {
          label: "Community",
          href: `${base}/community`,
          icon: "community",
          badge: "community",
          children: [
            { label: "Announcements", href: `${base}/community/announcements` },
            { label: "Groups & committees", href: `${base}/community/groups` },
            { label: "Polls", href: `${base}/community/polls`, badge: "polls" },
            { label: "Quizzes & trivia", href: `${base}/community/quizzes`, badge: "quizzes" },
          ],
        },
        { label: "Birthdays", href: `${base}/birthdays`, icon: "cake", badge: "birthdays" },
        {
          label: "EXCOs",
          href: `${base}/excos`,
          icon: "exco",
          badge: "excos",
          children: [
            { label: "Current EXCO", href: `${base}/excos` },
            { label: "Elections", href: `${base}/elections`, badge: "elections" },
          ],
        },
        { label: "Projects", href: `${base}/projects`, icon: "project" },
      ],
    },
    {
      title: "Money & records",
      items: [
        {
          label: "Finances",
          href: `${base}/finances`,
          icon: "finance",
          badge: "dues",
          // One Finances menu for everyone. The officer pages below only show to
          // roles that can use them.
          children: [
            { label: "Dues & payments", href: `${base}/finances/my-dues` },
            { label: "Set overview", href: `${base}/finances` },
            { label: "Dues & levies", href: `${base}/finances/dues`, permission: ["finance.dues_manage", "finance.view"] },
            { label: "Payments", href: `${base}/finances/payments`, permission: ["finance.payments_confirm", "finance.view"] },
            { label: "Expenses", href: `${base}/finances/expenses`, permission: ["finance.expenses_record", "finance.expenses_approve", "finance.view"] },
            { label: "Reports & export", href: `${base}/finances/reports`, permission: ["finance.export", "finance.statements", "finance.view"] },
            { label: "Payment accounts", href: `${base}/finances/accounts`, permission: "finance.statements" },
          ],
        },
        {
          label: "Resources",
          href: `${base}/resources`,
          icon: "resources",
          children: [
            { label: "Albums", href: `${base}/resources/albums` },
            { label: "Documents", href: `${base}/resources/documents` },
            { label: "Useful links", href: `${base}/resources/links` },
          ],
        },
      ],
    },
    {
      title: "Administration",
      items: [
        {
          label: "Manage set",
          href: `${base}/admin`,
          icon: "briefcase",
          badge: "pending",
          children: [
            { label: "Members", href: `${base}/admin/members`, badge: "pending" },
            { label: "Classes, houses & hostels", href: `${base}/admin/school` },
            { label: "EXCO", href: `${base}/excos` },
            { label: "Roles & permissions", href: `${base}/admin/roles` },
            { label: "Invites", href: `${base}/admin/invites` },
          ],
        },
        {
          label: "Safety & tools",
          href: `${base}/admin/moderation`,
          icon: "shield",
          children: [
            { label: "Moderation", href: `${base}/admin/moderation` },
            { label: "Automations", href: `${base}/admin/automations` },
            { label: "Integrations", href: `${base}/admin/integrations` },
            { label: "Audit log", href: `${base}/admin/audit` },
          ],
        },
      ],
    },
    {
      title: "You",
      items: [
        {
          label: "Settings",
          href: `${base}/settings`,
          icon: "settings",
          badge: "settings",
          children: [
            { label: "All settings", href: `${base}/settings`, badge: "settings" },
            ...(opts.permissions?.includes(VISITING) ? [] : [{ label: "Edit my set profile", href: `${base}/settings/profile` }]),
          ],
        },
      ],
    },
  ];
  // Members who don't run the money open Finances on their own dues and
  // payments; finance officers still land on the set overview.
  const financeOfficer = (opts.permissions ?? []).some((p) => p.startsWith("finance."));
  if (!financeOfficer) {
    const fin = sections.flatMap((s) => s.items).find((i) => i.href === `${base}/finances`);
    if (fin) fin.href = `${base}/finances/my-dues`;
  }
  // Sets that don't use departments shouldn't see the menu item at all.
  // Drop sub-links the viewer isn't allowed to use.
  for (const section of sections) {
    for (const item of section.items) {
      if (item.children) item.children = visibleChildren(item.children, opts.permissions);
      if (item.hrefFromFirstChild && item.children?.length) item.href = item.children[0].href;
    }
    section.items = section.items.filter((i) => !i.hrefFromFirstChild || i.children?.length);
  }
  return sections.map((sec) => ({
    ...sec,
    items: sec.items.filter((i) => showDepartments || !i.href.endsWith("/departments")),
  }));
}

export function departmentNavigation(setId: string, departmentId: string) {
  const base = `/s/${setId}/departments/${departmentId}`;
  return [
    { label: "Overview", href: base, icon: "home" as IconName },
    { label: "Members", href: `${base}/members`, icon: "people" as IconName },
    { label: "Channels", href: `${base}/channels`, icon: "chat" as IconName },
    { label: "Announcements", href: `${base}/announcements`, icon: "megaphone" as IconName },
    { label: "Events", href: `${base}/events`, icon: "calendar" as IconName },
    { label: "Dues", href: `${base}/dues`, icon: "wallet" as IconName },
    { label: "Settings", href: `${base}/settings`, icon: "settings" as IconName },
  ];
}
