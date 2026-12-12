"use client";

import { useSearchParams } from "next/navigation";
import { Alert } from "@/components/forms";

/** Shows a failed save's message (the formError query parameter). */
export function FormErrorBanner() {
  const message = useSearchParams().get("formError");
  if (!message) return null;
  return (
    <div className="-mt-3 mb-6">
      <Alert tone="error">{message}</Alert>
    </div>
  );
}
