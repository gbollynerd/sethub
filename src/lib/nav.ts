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
  /** Hide the link unless the viewer has this permission. */
  permission?: string;
}

/** Sub-links the viewer may see (permission-gated ones dropped). */
export function visibleChildren(children: NavChild[] | undefined, permissions: string[] = []) {
  return (children ?? []).filter((c) => !c.permission || permissions.includes(c.permission));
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
            { label: "My dues & payments", href: `${base}/finances/my-dues`, group: "Just for you" },
            { label: "Overview", href: `${base}/finances`, group: "Whole set" },
            { label: "Dues & levies", href: `${base}/finances/dues`, group: "Whole set" },
            { label: "All payments", href: `${base}/finances/payments`, group: "Whole set" },
            { label: "Expenses", href: `${base}/finances/expenses`, group: "Whole set" },
            { label: "Reports & export", href: `${base}/finances/reports`, group: "Whole set" },
            { label: "Payment accounts", href: `${base}/finances/accounts`, group: "Whole set", permission: "finance.statements" },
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
            { label: "Members", href: `${base}/admin/members` },
            { label: "Houses & hostels", href: `${base}/admin/school` },
            { label: "EXCO", href: `${base}/excos` },
            { label: "Roles & permissions", href: `${base}/admin/roles` },
            { label: "Invites", href: `${base}/admin/invites` },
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
