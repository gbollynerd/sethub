"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Spinner } from "@/components/forms";

/** "Show my birthday to my set" switch (day and month only). */
export function BirthdayVisibility({
  userId,
  hasBirthday,
  visible,
}: {
  userId: string;
  hasBirthday: boolean;
  visible: boolean;
}) {
  const router = useRouter();
  const [on, setOn] = useState(visible);
  const [pending, start] = useTransition();

  if (!hasBirthday) {
    return (
      <div className="card flex flex-wrap items-center gap-3 p-4">
        <p className="min-w-0 flex-1 text-sm">
          <strong>Add your birthday</strong> so classmates can celebrate you. Only the day and month are shown.
        </p>
        <Link href="/account" className="btn btn-primary btn-sm">Add birthday</Link>
      </div>
    );
  }

  const toggle = () => {
    const next = !on;
    setOn(next);
    start(async () => {
      await createClient()
        .from("profile_privacy")
        .upsert({ user_id: userId, date_of_birth: next ? "set_members" : "private" }, { onConflict: "user_id" });
      router.refresh();
    });
  };

  return (
    <button type="button" role="switch" aria-checked={on} onClick={toggle} className="card flex w-full items-center gap-3 p-4 text-left">
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">Show my birthday to my set</span>
        <span className="block text-xs text-[var(--color-muted)]">
          {on ? "Classmates see your day and month and can send you cards." : "Hidden — you won't appear in birthday lists or shout-outs."}
        </span>
      </span>
      {pending ? <Spinner size={14} /> : null}
      <span className={`relative h-6 w-11 shrink-0 rounded-full transition ${on ? "bg-[var(--color-brand-fill)]" : "bg-[var(--color-switch-off)]"}`}>
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "left-[1.375rem]" : "left-0.5"}`} />
      </span>
    </button>
  );
}
