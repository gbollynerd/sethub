"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Alert, Spinner } from "@/components/forms";
import { IconArrow } from "@/components/icons";

export function RedeemInvite({
  token,
  departmentName,
  existingMember = false,
  departments = [],
  departmentRequired = false,
}: {
  token: string;
  departmentName: string | null;
  /** Already in the set; only joining the invite's department. */
  existingMember?: boolean;
  /** The set's departments, for a new member to pick from. */
  departments?: Array<{ id: string; name: string }>;
  departmentRequired?: boolean;
}) {
  const router = useRouter();
  const [nickname, setNickname] = useState("");
  const [course, setCourse] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const pickDepartment = !existingMember && departments.length > 0;

  const accept = () => {
    setError(null);
    if (pickDepartment && departmentRequired && !departmentId) {
      setError("Choose your department.");
      return;
    }
    start(async () => {
      const supabase = createClient();
      const { data, error: err } = await supabase.rpc("redeem_invite", {
        p_token: token,
        p_profile: existingMember ? {} : { nickname, course, department_id: departmentId || null },
      });
      if (err) {
        setError(err.message);
        return;
      }
      const result = data as { set_id: string; department_id: string | null; status?: string } | null;
      if (result?.set_id) {
        router.push(
          result.status === "pending"
            ? `/app/pending/${result.set_id}`
            : result.department_id
              ? `/s/${result.set_id}/departments/${result.department_id}?welcome=1`
              : `/s/${result.set_id}?welcome=1`,
        );
        router.refresh();
      }
    });
  };

  if (existingMember) {
    return (
      <div>
        <p className="text-sm leading-relaxed text-[var(--color-muted)]">
          You're already a member of this set. Accept to join {departmentName ?? "the department"} too.
        </p>
        {error ? <div className="mt-4"><Alert tone="error">{error}</Alert></div> : null}
        <button onClick={accept} disabled={pending} className="btn btn-primary mt-6 w-full">
          {pending ? <><Spinner /> Joining…</> : <>Join {departmentName ?? "the department"} <IconArrow size={17} /></>}
        </button>
      </div>
    );
  }

  return (
    <div>
      <p className="text-sm leading-relaxed text-[var(--color-muted)]">
        Add a couple of details so your classmates recognise you
        {departmentName ? `, then you will land in the ${departmentName} community` : ""}.
      </p>

      {error ? <div className="mt-4"><Alert tone="error">{error}</Alert></div> : null}

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <div className="min-w-0">
          <label className="field-label" htmlFor="invite-nickname">School nickname</label>
          <input
            id="invite-nickname"
            className="field"
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            placeholder="What were you called?"
          />
        </div>
        <div className="min-w-0">
          <label className="field-label" htmlFor="invite-course">Course or class</label>
          <input
            id="invite-course"
            className="field"
            value={course}
            onChange={(e) => setCourse(e.target.value)}
            placeholder="B.Sc. Computer Science"
          />
        </div>
        {pickDepartment ? (
          <div className="min-w-0 sm:col-span-2">
            <label className="field-label" htmlFor="invite-department">
              Department{departmentRequired ? " *" : ""}
            </label>
            <select
              id="invite-department"
              className="field"
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              required={departmentRequired}
            >
              <option value="">{departmentRequired ? "Choose your department" : "Choose your department (optional)"}</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
            <p className="mt-1.5 text-xs text-[var(--color-subtle)]">
              You'll be added to this department and its channels.
            </p>
          </div>
        ) : null}
      </div>

      <button onClick={accept} disabled={pending} className="btn btn-primary mt-6 w-full">
        {pending ? <><Spinner /> Joining…</> : <>Accept invite <IconArrow size={17} /></>}
      </button>
    </div>
  );
}
