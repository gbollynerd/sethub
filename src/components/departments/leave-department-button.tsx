"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { confirmDialog } from "@/lib/confirm-dialog";
import { Spinner } from "@/components/forms";

export function LeaveDepartmentButton({
  departmentId, setId, name, isAdmin = false,
}: {
  departmentId: string;
  setId: string;
  name: string;
  isAdmin?: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const leave = async () => {
    const ok = await confirmDialog({
      title: `Leave ${name}?`,
      message:
        `You'll leave its channels and groups and stop seeing its announcements, events and dues.` +
        (isAdmin ? " You'll also lose your department admin role." : "") +
        " You can join again later if the department is open.",
      confirmLabel: "Leave department",
    });
    if (!ok) return;
    start(async () => {
      setError(null);
      const supabase = createClient();
      const { error: err } = await supabase.rpc("leave_department", { p_department_id: departmentId });
      if (err) {
        setError(err.message);
        return;
      }
      router.push(`/s/${setId}/departments?left=${encodeURIComponent(name)}`);
      router.refresh();
    });
  };

  return (
    <div>
      <button onClick={leave} disabled={pending} className="btn btn-ghost btn-sm">
        {pending ? <><Spinner /> Leaving…</> : "Leave department"}
      </button>
      {error ? <p role="alert" className="mt-1.5 max-w-xs text-xs text-[var(--color-critical-ink)]">{error}</p> : null}
    </div>
  );
}
