/** Approval states for documents, album photos and useful links. */
export type ResourceStatus = "pending" | "approved" | "rejected";

export const RESOURCE_STATUS: Record<ResourceStatus, { label: string; tone: "caution" | "critical" | "positive" }> = {
  pending: { label: "Waiting for approval", tone: "caution" },
  rejected: { label: "Not approved", tone: "critical" },
  approved: { label: "Shared", tone: "positive" },
};

/** The PostgREST filter for "approved, or added by me" (what a list shows). */
export const visibleTo = (userId: string, ownerColumn = "uploaded_by") =>
  `status.eq.approved,${ownerColumn}.eq.${userId}`;
