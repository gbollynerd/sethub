"use client";

import { useTransition } from "react";
import { signOut } from "@/app/(auth)/actions";
import { removePushSubscription } from "@/lib/push";

/** Sign out, for pages outside a set (inside one, it's in the account menu). */
export function SignOutButton({ className = "btn btn-quiet btn-sm shrink-0 whitespace-nowrap max-sm:px-3 max-[374px]:px-2" }: { className?: string }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      className={className}
      onClick={() =>
        start(async () => {
          // Stop this device getting the account's notifications, but never let that block signing out.
          await Promise.race([removePushSubscription().catch(() => {}), new Promise((r) => setTimeout(r, 3000))]);
          await signOut();
        })
      }
    >
      {pending ? "Signing out…" : "Sign out"}
    </button>
  );
}
