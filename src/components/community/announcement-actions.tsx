"use client";

import { CharCount } from "@/components/char-count";
import { LIMITS } from "@/lib/text-limits";
import { confirmDialog } from "@/lib/confirm-dialog";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Alert, Spinner } from "@/components/forms";
import { IconEdit, IconTrash, IconWhatsapp } from "@/components/icons";

export interface EditableAnnouncement {
  id: string;
  title: string;
  body: string | null;
  summary: string | null;
  priority: string;
  is_pinned: boolean;
}

/**
 * Edit / delete controls on an announcement card. Shown to anyone holding
 * `announcements.manage` (EXCO and admins) and to the announcement's author.
 * RLS (`announcements_write`) enforces the same rule server-side.
 */
export function whatsappShareUrl(item: { title: string; body: string | null; summary: string | null }, link: string) {
  const text = `*${item.title}*\n\n${(item.body ?? item.summary ?? "").slice(0, 1200)}\n\nRead on SetHub: ${link}`;
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function AnnouncementActions({ item, setId }: { item: EditableAnnouncement; setId?: string }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(item.title);
  const [body, setBody] = useState(item.body ?? item.summary ?? "");
  const [priority, setPriority] = useState(item.priority);
  const [pin, setPin] = useState(item.is_pinned);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const save = () => {
    if (!title.trim() || !body.trim()) {
      setError("An announcement needs a title and a body.");
      return;
    }
    start(async () => {
      setError(null);
      const supabase = createClient();
      const { data, error: err } = await supabase
        .from("announcements")
        .update({
          title: title.trim(),
          body: body.trim(),
          summary: body.trim().slice(0, 200),
          priority,
          is_pinned: pin,
        })
        .eq("id", item.id)
        .select("id");
      if (err || !data?.length) {
        setError(err?.message ?? "You don't have permission to edit this announcement.");
        return;
      }
      setEditing(false);
      router.refresh();
    });
  };

  const remove = async () => {
    if (!(await confirmDialog(`Delete "${item.title}"? Members will no longer see it. This can't be undone.`))) return;
    start(async () => {
      setError(null);
      const supabase = createClient();
      const { data, error: err } = await supabase.from("announcements").delete().eq("id", item.id).select("id");
      if (err || !data?.length) {
        setError(err?.message ?? "You don't have permission to delete this announcement.");
        return;
      }
      router.refresh();
    });
  };

  if (!editing) {
    return (
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        {setId ? (
          <a
            href={whatsappShareUrl(
              item,
              `${typeof window === "undefined" ? "" : window.location.origin}/s/${setId}/community/announcements#${item.id}`,
            )}
            target="_blank"
            rel="noreferrer"
            className="btn btn-soft btn-sm"
          >
            <IconWhatsapp size={14} /> Share to WhatsApp
          </a>
        ) : null}
        <button type="button" onClick={() => setEditing(true)} className="btn btn-quiet btn-sm">
          <IconEdit size={14} /> Edit
        </button>
        <button
          type="button"
          onClick={remove}
          disabled={pending}
          className="btn btn-quiet btn-sm text-[var(--color-critical-ink)] hover:bg-[var(--color-critical-soft)]"
        >
          {pending ? <Spinner size={14} /> : <IconTrash size={14} />} Delete
        </button>
        {error ? <p className="w-full text-xs text-[var(--color-critical-ink)]">{error}</p> : null}
      </div>
    );
  }

  return (
    <div className="mt-4 space-y-3 border-t border-[var(--color-line)] pt-4">
      {error ? <Alert tone="error">{error}</Alert> : null}
      <div>
        <label className="field-label" htmlFor={`ann-t-${item.id}`}>Title</label>
        <input id={`ann-t-${item.id}`} className="field" maxLength={LIMITS.line} value={title} onChange={(e) => setTitle(e.target.value)} />
      </div>
      <div>
        <label className="field-label" htmlFor={`ann-b-${item.id}`}>Message</label>
        <textarea id={`ann-b-${item.id}`} className="field" rows={5} value={body} maxLength={LIMITS.announcement} onChange={(e) => setBody(e.target.value)} />
        <CharCount length={body.length} max={LIMITS.announcement} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="field-label" htmlFor={`ann-p-${item.id}`}>Priority</label>
          <select id={`ann-p-${item.id}`} className="field" value={priority} onChange={(e) => setPriority(e.target.value)}>
            <option value="low">Low</option>
            <option value="normal">Normal</option>
            <option value="high">Important</option>
            <option value="urgent">Urgent</option>
          </select>
        </div>
        <label className="flex cursor-pointer items-end gap-2.5 pb-2 text-sm">
          <input type="checkbox" checked={pin} onChange={(e) => setPin(e.target.checked)} className="h-4 w-4 accent-[var(--color-brand)]" />
          Pin to the top
        </label>
      </div>
      <div className="flex gap-2">
        <button type="button" onClick={() => setEditing(false)} className="btn btn-ghost btn-sm">Cancel</button>
        <button type="button" onClick={save} disabled={pending} className="btn btn-primary btn-sm flex-1">
          {pending ? <><Spinner /> Saving…</> : "Save changes"}
        </button>
      </div>
    </div>
  );
}
