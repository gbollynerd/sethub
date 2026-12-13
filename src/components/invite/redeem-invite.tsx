"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Alert, Spinner } from "@/components/forms";
import { IconArrow } from "@/components/icons";
import { EMPTY_CHOICES, JoinDetails, choicesProblem, type JoinOptions } from "@/components/onboarding/join-details";

export function RedeemInvite({
  token,
  departmentName,
  existingMember = false,
  options = null,
}: {
  token: string;
  departmentName: string | null;
  /** Already in the set; only joining the invite's department. */
  existingMember?: boolean;
  /** Department, house and hostel lists for a new member to pick from. */
  options?: JoinOptions | null;
}) {
  const router = useRouter();
  const [nickname, setNickname] = useState("");
  const [course, setCourse] = useState("");
  // Secondary schools have classes (SS3 Science A); universities have courses.
  const usesCourse = options?.uses_course ?? false;
  const [choices, setChoices] = useState(EMPTY_CHOICES);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const accept = () => {
    setError(null);
    const problem = existingMember ? null : choicesProblem(options, choices);
    if (problem) {
      setError(problem);
      return;
    }
    start(async () => {
      const supabase = createClient();
      const { data, error: err } = await supabase.rpc("redeem_invite", {
        p_token: token,
        p_profile: existingMember
          ? {}
          : {
              nickname,
              ...(usesCourse ? { course } : { class_arm: course }),
              department_id: choices.department_id || null,
              house_id: choices.house_id || null,
              hostel_id: choices.hostel_id || null,
            },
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
          <label className="field-label" htmlFor="invite-course">{usesCourse ? "Course / programme" : "Your class"}</label>
          <input
            id="invite-course"
            className="field"
            value={course}
            onChange={(e) => setCourse(e.target.value)}
            placeholder={usesCourse ? "e.g. B.Sc. Computer Science" : "e.g. SS3 Science A"}
          />
          {!usesCourse ? <p className="mt-1.5 text-xs text-[var(--color-subtle)]">The class you finished in. Optional.</p> : null}
        </div>
        <JoinDetails options={options} value={choices} onChange={setChoices} idPrefix="invite" />
      </div>

      <button onClick={accept} disabled={pending} className="btn btn-primary mt-6 w-full">
        {pending ? <><Spinner /> Joining…</> : <>Accept invite <IconArrow size={17} /></>}
      </button>
    </div>
  );
}
