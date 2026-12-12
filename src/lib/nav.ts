import type { IconName } from "@/components/icons";

export interface NavItem {
  label: string;
  href: string;
  icon: IconName;
  /** Permission required to see the item at all. */
  permission?: string;
  badge?: "unread" | "dues" | "pending";
  children?: NavChild[];
}

export interface NavChild {
  label: string;
  href: string;
  /** Heading shown above this link when it differs from the previous link's. */
  group?: string;
  /** Hide the link unless the viewer has this permission (or any of these). */
  permission?: string | string[];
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
 * (under Manage set), not "Finances". The set home only matches exactly.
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

export function navigation(
  setId: string,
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
          children: [
            { label: "All events", href: `${base}/events` },
            { label: "Calendar", href: `${base}/calendar` },
          ],
        },
        {
          label: "Community",
          href: `${base}/community`,
          icon: "community",
          children: [
            { label: "Announcements", href: `${base}/community/announcements` },
            { label: "Groups & committees", href: `${base}/community/groups` },
            { label: "Polls", href: `${base}/community/polls` },
            { label: "Quizzes & trivia", href: `${base}/community/quizzes` },
          ],
        },
        { label: "Birthdays", href: `${base}/birthdays`, icon: "cake" },
        {
          label: "EXCOs",
          href: `${base}/excos`,
          icon: "exco",
          children: [
            { label: "Current EXCO", href: `${base}/excos` },
            { label: "Elections", href: `${base}/elections` },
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
          children: [
            { label: "My dues & payments", href: `${base}/finances/my-dues` },
            { label: "Set overview", href: `${base}/finances` },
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
          icon: "shield",
          badge: "pending",
          children: [
            { label: "Members", href: `${base}/admin/members`, group: "Members & roles" },
            { label: "Houses & hostels", href: `${base}/admin/school`, group: "Members & roles" },
            { label: "EXCO", href: `${base}/excos`, group: "Members & roles" },
            { label: "Roles & permissions", href: `${base}/admin/roles`, group: "Members & roles" },
            { label: "Invites", href: `${base}/admin/invites`, group: "Members & roles" },
            // Finance setup and admin: each link only for roles that can use it.
            { label: "Dues & levies", href: `${base}/finances/dues`, group: "Finances", permission: "finance.dues_manage" },
            { label: "Payments", href: `${base}/finances/payments`, group: "Finances", permission: "finance.payments_confirm" },
            { label: "Expenses", href: `${base}/finances/expenses`, group: "Finances", permission: ["finance.expenses_record", "finance.expenses_approve"] },
            { label: "Reports & export", href: `${base}/finances/reports`, group: "Finances", permission: ["finance.export", "finance.statements"] },
            { label: "Payment accounts", href: `${base}/finances/accounts`, group: "Finances", permission: "finance.statements" },
            { label: "Moderation", href: `${base}/admin/moderation`, group: "Safety & tools" },
            { label: "Automations", href: `${base}/admin/automations`, group: "Safety & tools" },
            { label: "Integrations", href: `${base}/admin/integrations`, group: "Safety & tools" },
            { label: "Audit log", href: `${base}/admin/audit`, group: "Safety & tools" },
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
          children: [
            { label: "All settings", href: `${base}/settings` },
            { label: "Edit my set profile", href: `${base}/settings/profile` },
          ],
        },
      ],
    },
  ];
  // Sets that don't use departments shouldn't see the menu item at all.
  // Drop sub-links the viewer isn't allowed to use.
  for (const section of sections) {
    for (const item of section.items) {
      if (item.children) item.children = visibleChildren(item.children, opts.permissions);
    }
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
