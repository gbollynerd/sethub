"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { IconBell, IconBellOff, IconCheck } from "@/components/icons";

type Level = "all" | "mentions" | "none";

const OPTIONS: { value: Level; label: string; hint: string }[] = [
  { value: "all", label: "All messages", hint: "Every new message in this channel" },
  { value: "mentions", label: "Only @mentions", hint: "When someone mentions you, replies or reacts" },
  { value: "none", label: "Mute channel", hint: "No notifications from this channel" },
];

/** Per-channel notification level for the viewer (stored on their channel_members row). */
export function ChannelNotifyMenu({ channelId, membershipId }: { channelId: string; membershipId: string }) {
  const [level, setLevel] = useState<Level>("all");
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const supabase = createClient();
    supabase
      .from("channel_members")
      .select("notify_level, is_muted")
      .eq("channel_id", channelId)
      .eq("membership_id", membershipId)
      .maybeSingle()
      .then(({ data }) => {
        if (data) setLevel(data.is_muted ? "none" : ((data.notify_level as Level) ?? "all"));
      });
  }, [channelId, membershipId]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const choose = async (next: Level) => {
    const prev = level;
    setLevel(next);
    setOpen(false);
    setSaving(true);
    const { error } = await createClient()
      .from("channel_members")
      .update({ notify_level: next, is_muted: next === "none" })
      .eq("channel_id", channelId)
      .eq("membership_id", membershipId);
    if (error) setLevel(prev);
    setSaving(false);
  };

  const Icon = level === "none" ? IconBellOff : IconBell;
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        disabled={saving}
        className="btn btn-quiet btn-icon"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Channel notifications: ${OPTIONS.find((o) => o.value === level)?.label}`}
      >
        <Icon size={17} />
      </button>
      {open ? (
        <div role="menu" className="card animate-pop absolute right-0 top-full z-30 mt-2 w-64 p-1.5 shadow-xl">
          <p className="t-eyebrow px-2.5 pb-1 pt-1.5">Notify me about</p>
          {OPTIONS.map((o) => (
            <button
              key={o.value}
              type="button"
              role="menuitemradio"
              aria-checked={level === o.value}
              onClick={() => choose(o.value)}
              className="flex w-full items-start gap-2 rounded-[var(--radius-sm)] px-2.5 py-2 text-left transition hover:bg-[var(--color-surface-2)]"
            >
              <span className="mt-0.5 w-4 shrink-0 text-[var(--color-brand-dark)]">
                {level === o.value ? <IconCheck size={15} /> : null}
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-medium">{o.label}</span>
                <span className="block text-xs text-[var(--color-subtle)]">{o.hint}</span>
              </span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
