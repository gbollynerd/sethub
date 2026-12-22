// Shared by the report form (browser) and the Moderation page (server), so it must stay
// out of any "use client" file: the server gets a stand-in for those, not the list.

/** Reasons for reporting something posted. */
export const REPORT_REASONS = [
  { value: "harassment", label: "Harassment or bullying" },
  { value: "hate", label: "Hate or discrimination" },
  { value: "spam", label: "Spam, scam or advertising" },
  { value: "misinformation", label: "False or misleading" },
  { value: "privacy", label: "Shares someone's private information" },
  { value: "inappropriate", label: "Inappropriate or explicit" },
  { value: "other", label: "Something else" },
];

/** Reasons for reporting a person, rather than something they posted. */
export const MEMBER_REASONS = [
  { value: "not_member", label: "I don't think they were in this set" },
  { value: "impersonation", label: "Pretending to be someone else" },
  { value: "harassment", label: "Harassment or bullying" },
  { value: "inappropriate", label: "Inappropriate behaviour" },
  { value: "spam", label: "Spam, scam or asking for money" },
  { value: "privacy", label: "Sharing someone's private information" },
  { value: "other", label: "Something else" },
];
