"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";

// http(s) links and bare www. addresses. Trailing punctuation is left as text.
const URL_RE = /\b(https?:\/\/[^\s<>"']+|www\.[^\s<>"']+)/gi;
const TRAILING = /[.,;:!?)\]}'"…]+$/;

/**
 * Plain text with its web addresses turned into links. Links to SetHub itself
 * open in place (and show as a short path); other sites open in a new tab.
 */
export function Linkify({ text, className = "" }: { text: string; className?: string }) {
  const [origin, setOrigin] = useState<string | null>(null);
  useEffect(() => setOrigin(window.location.origin), []);

  const parts: ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(URL_RE)) {
    let raw = m[0];
    const trail = raw.match(TRAILING)?.[0] ?? "";
    if (trail) raw = raw.slice(0, -trail.length);
    const start = m.index ?? 0;
    if (start > last) parts.push(text.slice(last, start));
    const href = raw.startsWith("www.") ? `https://${raw}` : raw;
    const cls = `font-medium text-[var(--color-brand-deep)] underline decoration-[var(--color-brand)]/40 underline-offset-2 break-all hover:decoration-[var(--color-brand)] ${className}`;
    if (origin && href.startsWith(origin + "/")) {
      const path = href.slice(origin.length);
      parts.push(<Link key={start} href={path} className={cls}>{raw}</Link>);
    } else {
      parts.push(
        <a key={start} href={href} target="_blank" rel="noopener noreferrer nofollow" className={cls}>{raw}</a>,
      );
    }
    if (trail) parts.push(trail);
    last = start + m[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return <>{parts}</>;
}
