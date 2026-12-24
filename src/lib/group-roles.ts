/**
 * Roles inside a group or committee, most senior first. Keep in step with the
 * check in migration 0103. `leads` also moderate the group's channel; the
 * other titles say who does what and carry no extra access.
 */
export const GROUP_ROLES = [
  { key: "chair", label: "Chair", leads: true },
  { key: "vice_chair", label: "Vice chair", leads: true },
  { key: "coordinator", label: "Coordinator", leads: true },
  { key: "assistant_coordinator", label: "Assistant coordinator", leads: false },
  { key: "secretary", label: "Secretary", leads: true },
  { key: "assistant_secretary", label: "Assistant secretary", leads: false },
  { key: "treasurer", label: "Treasurer", leads: false },
  { key: "financial_secretary", label: "Financial secretary", leads: false },
  { key: "auditor", label: "Auditor", leads: false },
  { key: "publicity_secretary", label: "Publicity secretary (PRO)", leads: false },
  { key: "organising_secretary", label: "Organising secretary", leads: false },
  { key: "welfare_officer", label: "Welfare officer", leads: false },
  { key: "logistics_officer", label: "Logistics officer", leads: false },
  { key: "technical_officer", label: "Technical officer", leads: false },
  { key: "legal_adviser", label: "Legal adviser", leads: false },
  { key: "adviser", label: "Adviser", leads: false },
  { key: "patron", label: "Patron", leads: false },
  { key: "admin", label: "Group admin", leads: true },
  { key: "member", label: "Member", leads: false },
] as const;

/** For menus: plain member first, then by seniority. */
export const GROUP_ROLE_OPTIONS = [...GROUP_ROLES.filter((r) => r.key === "member"), ...GROUP_ROLES.filter((r) => r.key !== "member")];

export const isGroupRole = (role: string) => GROUP_ROLES.some((r) => r.key === role);
export const groupRoleLabel = (role: string) => GROUP_ROLES.find((r) => r.key === role)?.label ?? role;
export const groupRoleRank = (role: string) => {
  const i = GROUP_ROLES.findIndex((r) => r.key === role);
  return i < 0 ? GROUP_ROLES.length : i;
};
