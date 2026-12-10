export type VerificationStatus = "verified" | "in_review" | "unverified" | "rejected";

export interface VerificationState {
  status: VerificationStatus;
  verified_at?: string | null;
  note?: string | null;
  vouches?: number;
  vouches_suggested?: number;
  i_vouched?: boolean;
  i_am_owner?: boolean;
  owner_name?: string | null;
  request?: {
    id: string;
    status: string;
    role_in_set: string;
    evidence: string;
    contact_phone: string | null;
    created_at: string;
    review_note: string | null;
  } | null;
  open_reports?: number | null;
}

export const REPORT_KINDS = [
  { value: "claim_ownership", label: "I (or our EXCO) should be running this set" },
  { value: "impersonation", label: "The organiser isn't who they claim to be" },
  { value: "wrong_school", label: "It's under the wrong school or year" },
  { value: "duplicate", label: "It duplicates our existing class group" },
  { value: "other", label: "Something else" },
] as const;
