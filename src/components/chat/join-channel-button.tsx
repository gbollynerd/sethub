"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Spinner } from "@/components/forms";

/** Joins an open channel and opens it. */
export function JoinChannelButton({ setId, channelId, membershipId, name }: { setId: string; channelId: string; membershipId: string; name: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const join = () =>
    start(async () => {
      setError(null);
      const { error: err } = await createClient()
        .from("channel_members")
        .upsert({ channel_id: channelId, membership_id: membershipId }, { onConflict: "channel_id,membership_id", ignoreDuplicates: true });
      if (err) {
        setError("That didn't work. Try again.");
        return;
      }
      router.push(`/s/${setId}/chat/${channelId}`);
      router.refresh();
    });

  return (
    <span className="flex shrink-0 flex-col items-end gap-1">
      <button type="button" onClick={join} disabled={pending} className="btn btn-primary btn-sm" aria-label={`Join ${name}`}>
        {pending ? <Spinner /> : null} Join
      </button>
      {error ? <span role="alert" className="text-xs text-[var(--color-critical-ink)]">{error}</span> : null}
    </span>
  );
}
