"use client";

import { useEffect, useState } from "react";
import { IconCopy, IconWhatsapp } from "@/components/icons";

/**
 * Share a page of the set on WhatsApp or copy its link. Members who open the
 * link go straight to the page; anyone signed out signs in first and then
 * lands on it.
 */
export function ShareLink({
  path,
  label,
  title,
  cta,
  className = "",
}: {
  /** Path inside the app, e.g. /s/<set>/community/polls/<id>. */
  path: string;
  /** What it is: Poll, Quiz, Election, Project. */
  label: string;
  title: string;
  /** Line before the link, e.g. "Vote here". */
  cta: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  const [url, setUrl] = useState(path);

  useEffect(() => setUrl(`${window.location.origin}${path}`), [path]);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(t);
  }, [copied]);

  const message = `${label}: ${title}\n${cta}: ${url}`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const el = document.createElement("textarea");
      el.value = url;
      document.body.appendChild(el);
      el.select();
      document.execCommand("copy");
      el.remove();
    }
    setCopied(true);
  };

  return (
    <div className={`flex flex-wrap items-center gap-2 ${className}`}>
      <a
        href={`https://wa.me/?text=${encodeURIComponent(message)}`}
        target="_blank"
        rel="noopener noreferrer"
        className="btn btn-soft btn-sm whitespace-nowrap"
      >
        <IconWhatsapp size={15} /> Share on WhatsApp
      </a>
      <button type="button" onClick={copy} className="btn btn-quiet btn-sm whitespace-nowrap" aria-live="polite">
        <IconCopy size={15} /> {copied ? "Link copied" : "Copy link"}
      </button>
    </div>
  );
}
