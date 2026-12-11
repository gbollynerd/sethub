"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/**
 * /chat with no channel picked. On phones the channel list (rendered by the
 * chat layout) is the page, so nothing happens here. On wider screens, where
 * the list sits beside the conversation, open the default channel.
 */
export function ChatLanding({ href }: { href: string | null }) {
  const router = useRouter();
  useEffect(() => {
    if (href && window.matchMedia("(min-width: 640px)").matches) router.replace(href);
  }, [href, router]);
  return (
    <div className="hidden h-full items-center justify-center p-8 text-sm text-[var(--color-muted)] sm:flex">
      {href ? "Opening chat…" : "Choose a channel to start."}
    </div>
  );
}
