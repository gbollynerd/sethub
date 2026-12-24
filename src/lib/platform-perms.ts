export type PlatformPerm =
  | "sets.manage" | "sets.create" | "sets.delete" | "sets.verify" | "schools.manage" | "people.view" | "numbers.view" | "team.manage";

export type PlatformAccess = { full: boolean; permissions: PlatformPerm[] };

export const holds = (a: PlatformAccess, p: PlatformPerm) => a.full || a.permissions.includes(p);

/** Must match the list in migration 0101. */
export const PLATFORM_PERMS: Array<{ key: PlatformPerm; label: string; hint: string }> = [
  { key: "sets.manage", label: "Open and manage every set", hint: "Members, roles, dues, events and settings, plus who owns the set. Private chats stay private." },
  { key: "sets.create", label: "Create sets", hint: "Start a set for a school and choose its owner." },
  { key: "sets.verify", label: "Verify sets and handle reports", hint: "Approve or reject verification, and close reports and ownership claims." },
  { key: "sets.delete", label: "Delete sets", hint: "Remove a set for good, and decide deletion requests." },
  { key: "schools.manage", label: "Manage schools", hint: "Add, edit, hide and delete schools, their crests, and members' suggestions." },
  { key: "people.view", label: "Look people up", hint: "Find any account by name or email and see its sets." },
  { key: "numbers.view", label: "See the numbers", hint: "Growth, activity and money totals across SetHub." },
  { key: "team.manage", label: "Manage the admin team", hint: "Add and remove admins, and see the activity log." },
];
export const permLabel = (k: string) => PLATFORM_PERMS.find((p) => p.key === k)?.label ?? k;
