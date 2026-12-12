"use client";

import { useEffect, useRef } from "react";
import { confirmDialog } from "@/lib/confirm-dialog";

/**
 * Sits inside a dues form. If it's submitted without a due date, asks first:
 * without one the due never shows as overdue and members aren't nudged. A
 * date stays optional for open-ended collections (e.g. a donation drive).
 */
export function DueDateCheck({ fieldName = "due_date", action = "Create" }: { fieldName?: string; action?: "Create" | "Save" }) {
  const marker = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const form = marker.current?.closest("form");
    if (!form) return;
    const onSubmit = (e: SubmitEvent) => {
      if (form.dataset.noDateOk === "1") {
        delete form.dataset.noDateOk;
        return;
      }
      const field = form.elements.namedItem(fieldName) as HTMLInputElement | null;
      if (!field || field.value) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      const submitter = e.submitter as HTMLButtonElement | null;
      void confirmDialog({
        title: `${action} without a due date?`,
        message:
          "Without a due date this never shows as overdue, so members aren't nudged and reminders have nothing to point to. Add one unless the collection is truly open-ended, like a donation drive.",
        confirmLabel: `${action} without a date`,
        cancelLabel: "Add a due date",
        tone: "default",
      }).then((ok) => {
        if (!ok) {
          field.focus();
          try { field.showPicker?.(); } catch { /* not supported */ }
          return;
        }
        form.dataset.noDateOk = "1";
        form.requestSubmit(submitter ?? undefined);
      });
    };
    form.addEventListener("submit", onSubmit, { capture: true });
    return () => form.removeEventListener("submit", onSubmit, { capture: true });
  }, [fieldName, action]);

  return <span ref={marker} hidden />;
}
