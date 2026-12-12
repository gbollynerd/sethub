/** Plain-language labels for payment and dues statuses, shown to members. */

export const PAYMENT_STATUS: Record<string, { label: string; tone: "positive" | "caution" | "critical" | "default" | "plum" }> = {
  submitted: { label: "Awaiting confirmation", tone: "caution" },
  pending: { label: "Awaiting confirmation", tone: "caution" },
  confirmed: { label: "Confirmed", tone: "positive" },
  failed: { label: "Rejected", tone: "critical" },
  refunded: { label: "Refunded", tone: "default" },
  waived: { label: "Waived", tone: "plum" },
  partial: { label: "Part confirmed", tone: "caution" },
};

export const DUES_STATUS: Record<string, { label: string; tone: "positive" | "caution" | "critical" | "default" | "plum" }> = {
  pending: { label: "Unpaid", tone: "default" },
  submitted: { label: "Unpaid", tone: "default" },
  partial: { label: "Part paid", tone: "caution" },
  confirmed: { label: "Paid", tone: "positive" },
  waived: { label: "Waived", tone: "plum" },
  failed: { label: "Unpaid", tone: "default" },
  refunded: { label: "Refunded", tone: "default" },
};
