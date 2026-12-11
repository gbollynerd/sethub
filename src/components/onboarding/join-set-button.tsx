"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Spinner } from "@/components/forms";

/** Joins (or asks to join) a set, then opens the link the person came from. */
export function JoinSetButton({
  setId,
  open,
  next,
  departments = [],
  departmentRequired = false,
}: {
  setId: string;
  open: boolean;
  next: string;
  departments?: Array<{ id: string; name: string }>;
  departmentRequired?: boolean;
}) {
  const [departmentId, setDepartmentId] = useState("");
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const join = () =>
    start(async () => {
      setError(null);
      if (departmentRequired && !departmentId) {
        setError("Choose your department.");
        return;
      }
      const supabase = createClient();
      const { error: joinErr } = await supabase.rpc("join_set", {
        p_set_id: setId,
        p_department_id: departmentId || null,
        p_profile: {},
      });
      if (joinErr) {
        setError(joinErr.message || "We couldn't add you to this set. Try again.");
        return;
      }
      router.push(open ? next : `/app/pending/${setId}`);
      router.refresh();
    });

  return (
    <div className="mx-auto mt-8 max-w-sm">
      {departments.length ? (
        <div className="mb-4 text-left">
          <label className="field-label" htmlFor="join-department">
            Department{departmentRequired ? " *" : ""}
          </label>
          <select
            id="join-department"
            className="field"
            value={departmentId}
            onChange={(e) => setDepartmentId(e.target.value)}
          >
            <option value="">{departmentRequired ? "Choose your department" : "Choose your department (optional)"}</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>
        </div>
      ) : null}
      <button type="button" onClick={join} disabled={pending} className="btn btn-primary">
        {pending ? <Spinner /> : null} {open ? "Join and open the link" : "Ask to join"}
      </button>
      {error ? <p className="mt-3 text-sm text-[var(--color-critical-ink)]">{error}</p> : null}
    </div>
  );
}
