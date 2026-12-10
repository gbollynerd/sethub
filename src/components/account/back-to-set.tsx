"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";

const KEY = "sethub-settings-return";

/** "← Settings" link on account pages that returns to the set you came from. */
export function BackToSet() {
  const params = useSearchParams();
  const [href, setHref] = useState<string | null>(null);

  useEffect(() => {
    const from = params.get("from");
    const safe = from && /^\/s\/[0-9a-f-]{36}(\/[\w/-]*)?$/i.test(from) ? from : null;
    try {
      if (safe) window.sessionStorage.setItem(KEY, safe);
      setHref(safe ?? window.sessionStorage.getItem(KEY));
    } catch {
      setHref(safe);
    }
  }, [params]);

  return (
    <Link href={href ?? "/app"} className="btn btn-ghost btn-sm">
      ← {href ? "Settings" : "My communities"}
    </Link>
  );
}
