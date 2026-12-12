"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { IconBell, IconClose } from "@/components/icons";

/** The current sign-in's id (from the access token), so a dismissal lasts one login. */
async function loginId(): Promise<string | null> {
  const { data } = await createClient().auth.getSession();
  const token = data.session?.access_token;
  if (!token) return null;
  try {
    const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return (payload.session_id as string | undefined) ?? null;
  } catch {
    return null;
  }
}

/**
 * Reminds a member who owes to pay. Closing it hides it until they next sign
 * in, then it shows again; it disappears for good once they're paid up.
 */
export function DuesReminderBanner({
  setId,
  amount,
  overdueCount,
  dueCount,
  payHref,
}: {
  setId: string;
  amount: string;
  overdueCount: number;
  dueCount: number;
  payHref: string;
}) {
  const [key, setKey] = useState<string | null>(null);
  const [show, setShow] = useState(false);

  useEffect(() => {
    let alive = true;
    loginId().then((id) => {
      if (!alive) return;
      const k = `sethub:dues-banner:${setId}:${id ?? "session"}`;
      setKey(k);
      let dismissed = false;
      try {
        dismissed = (id ? localStorage : sessionStorage).getItem(k) === "1";
      } catch {
        /* storage blocked: just show it */
      }
      setShow(!dismissed);
    });
    return () => {
      alive = false;
    };
  }, [setId]);

  const close = () => {
    setShow(false);
    if (!key) return;
    try {
      (key.endsWith(":session") ? sessionStorage : localStorage).setItem(key, "1");
    } catch {
      /* ignore */
    }
  };

  if (!show) return null;

  return (
    <div
      role="region"
      aria-label="Dues reminder"
      className="animate-rise mb-6 flex items-start gap-3 rounded-[var(--radius-lg)] border border-[var(--color-caution)]/50 bg-[var(--color-caution-soft)] p-4 sm:items-center sm:p-5"
    >
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[var(--color-surface)] text-[var(--color-caution-ink)]">
        <IconBell size={20} mono />
      </span>
      <div className="min-w-0 flex-1 sm:flex sm:items-center sm:gap-4">
        <div className="min-w-0 flex-1">
          <p className="font-display font-semibold text-[var(--color-ink)]">
            {overdueCount
              ? `You have ${amount} in dues, ${overdueCount} overdue`
              : `You have ${amount} in dues to pay`}
          </p>
          <p className="mt-0.5 text-sm text-[var(--color-ink-2)]">
            {dueCount === 1 ? "1 unpaid due" : `${dueCount} unpaid dues`}. Transfer to the set&apos;s account, then
            record it here. It takes a minute.
          </p>
        </div>
        <Link href={payHref} className="btn btn-primary btn-sm mt-3 sm:mt-0 sm:shrink-0">
          Pay now
        </Link>
      </div>
      <button type="button" onClick={close} aria-label="Close the dues reminder until you next sign in"
        className="btn btn-quiet btn-icon -mr-1 -mt-1 shrink-0 sm:mt-0">
        <IconClose size={18} />
      </button>
    </div>
  );
}
