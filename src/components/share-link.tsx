"use client";

import { useEffect, useState } from "react";
import { IconCheck, IconCopy, IconWhatsapp } from "@/components/icons";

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
  whatsappClassName = "",
  copyClassName = "btn-quiet",
  compact = false,
}: {
  /** Path inside the app, e.g. /s/<set>/community/polls/<id>. */
  path: string;
  /** What it is: Poll, Quiz, Election, Project. */
  label: string;
  title: string;
  /** Line before the link, e.g. "Vote here". */
  cta: string;
  /** Wrapper classes. Pass "contents" to let the two buttons join a parent grid. */
  className?: string;
  /** Extra classes for the WhatsApp button (e.g. to span a grid row). */
  whatsappClassName?: string;
  /** Button style for "Copy link" (default quiet). */
  copyClassName?: string;
  /** Icon-only buttons, for tight rows such as table cells. */
  compact?: boolean;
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
    await copyText(url);
    setCopied(true);
  };

  if (compact) {
    return (
      <span className={`inline-flex items-center gap-1 ${className}`}>
        <a
          href={`https://wa.me/?text=${encodeURIComponent(message)}`}
          target="_blank"
          rel="noopener noreferrer"
          className={`btn btn-quiet btn-sm px-2 ${whatsappClassName}`}
          aria-label={`Share ${title} on WhatsApp`}
          title="Share on WhatsApp"
        >
          <IconWhatsapp size={15} />
        </a>
        <button
          type="button" onClick={copy}
          className={`btn ${copyClassName} btn-sm px-2`}
          aria-label={copied ? "Link copied" : `Copy link to ${title}`}
          title={copied ? "Link copied" : "Copy link"}
        >
          {copied ? <IconCheck size={15} /> : <IconCopy size={15} />}
        </button>
      </span>
    );
  }

  return (
    <div className={className.includes("contents") ? className : `flex flex-wrap items-center gap-2 ${className}`}>
      <a
        href={`https://wa.me/?text=${encodeURIComponent(message)}`}
        target="_blank"
        rel="noopener noreferrer"
        className={`btn btn-soft btn-sm whitespace-nowrap ${whatsappClassName}`}
      >
        <IconWhatsapp size={15} /> Share on WhatsApp
      </a>
      <button type="button" onClick={copy} className={`btn ${copyClassName} btn-sm whitespace-nowrap`} aria-live="polite">
        <IconCopy size={15} /> {copied ? "Link copied" : "Copy link"}
      </button>
    </div>
  );
}

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const el = document.createElement("textarea");
    el.value = text;
    document.body.appendChild(el);
    el.select();
    document.execCommand("copy");
    el.remove();
  }
}

/** Copy any text (e.g. an outside URL) with one tap. */
export function CopyButton({
  value,
  label = "Copy link",
  className = "btn-quiet",
}: {
  value: string;
  label?: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(t);
  }, [copied]);
  return (
    <button
      type="button"
      onClick={async () => { await copyText(value); setCopied(true); }}
      className={`btn ${className} btn-sm whitespace-nowrap`}
      aria-live="polite"
    >
      {copied ? <IconCheck size={15} /> : <IconCopy size={15} />} {copied ? "Copied" : label}
    </button>
  );
}
