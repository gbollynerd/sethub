"use client";

import { CharCount } from "@/components/char-count";
import { LIMITS } from "@/lib/text-limits";
import { confirmDialog } from "@/lib/confirm-dialog";
import { useDialog } from "@/lib/use-dialog";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Linkify } from "@/components/linkify";
import { createClient } from "@/lib/supabase/client";
import { Avatar, Badge, PersonLink } from "@/components/ui";
import { Spinner } from "@/components/forms";
import { useRouter } from "next/navigation";
import {
  IconHash, IconLock, IconMegaphone, IconPin, IconSend, IconUpload, IconChevron, IconClose, IconPeople,
  IconDocument, IconDownload,
} from "@/components/icons";
import { Portal, useModal } from "@/components/portal";
import { formatDate, formatTime, relativeTime, plural } from "@/lib/format";
import { ReportDialog } from "@/components/moderation/report-dialog";
import { ChannelMembersPanel, type PanelMember } from "@/components/chat/channel-members-panel";
import { ChannelNotifyMenu } from "@/components/chat/channel-notify-menu";
import { shrinkImage } from "@/lib/shrink-image";

interface Message {
  id: string;
  body: string | null;
  created_at: string;
  edited_at: string | null;
  is_pinned: boolean;
  reaction_count: number;
  author_id: string | null;
  membership_id: string | null;
  kind: string;
  author_name?: string | null;
  author_avatar?: string | null;
}

export interface ChatAttachment {
  id: string;
  messageId: string;
  kind: string;
  name: string;
  mime: string | null;
  size: number | null;
  path: string;
  createdAt: string;
  url: string | null;
}

const MAX_FILE_MB = 25;
const MAX_FILES = 6;

function fileSize(bytes: number | null) {
  if (!bytes) return "";
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

interface Props {
  setId: string;
  channel: {
    id: string;
    name: string;
    topic: string | null;
    visibility: string;
    is_announcement: boolean;
    is_default: boolean;
    member_count: number;
    department_name: string | null;
    department_id: string | null;
    linked_group: { id: string; name: string } | null;
  };
  membershipId: string;
  userId: string;
  canPost: boolean;
  canModerate: boolean;
  canManageChannel: boolean;
  initialMessages: Message[];
  /** True when older messages exist beyond the first page. */
  hasEarlier?: boolean;
  members: PanelMember[];
  attachments: ChatAttachment[];
}

const QUICK_REACTIONS = ["👍", "❤️", "😂", "🎉", "🙏", "🔥"];

// Curated, dependency-free emoji set grouped by category — avoids pulling in
// a picker library (and its assets) just to let people react/type emoji.
const EMOJI_GROUPS: Array<{ label: string; emojis: string[] }> = [
  {
    label: "Smileys",
    emojis: [
      "😀", "😃", "😄", "😁", "😆", "😅", "🤣", "😂", "🙂", "🙃", "😉", "😊", "😇", "🥰", "😍", "😘",
      "😋", "😛", "🤪", "😜", "🤔", "🤨", "😐", "🙄", "😏", "😮", "😴", "😌", "😒", "🙁", "😢", "😭",
      "😤", "😠", "🤯", "😳", "🥵", "🥶", "😱", "🤗", "🤫", "😬",
    ],
  },
  {
    label: "Gestures & people",
    emojis: [
      "👍", "👎", "👌", "🤞", "✌️", "🤟", "🤘", "👊", "✊", "👏", "🙌", "👐", "🙏", "💪", "👋", "🤙",
      "🤝", "✋", "👆", "👇", "👈", "👉", "🫶",
    ],
  },
  {
    label: "Hearts & symbols",
    emojis: [
      "❤️", "🧡", "💛", "💚", "💙", "💜", "🖤", "🤍", "💔", "💕", "💯", "✨", "🔥", "⭐", "💫", "💥",
      "🎉", "🎊", "🏆", "🥇", "✅", "❌", "❓", "❗", "⚠️",
    ],
  },
  {
    label: "Animals & nature",
    emojis: [
      "🐶", "🐱", "🐭", "🐰", "🦊", "🐻", "🐼", "🐨", "🐯", "🦁", "🐮", "🐸", "🙈", "🙉", "🙊", "🐧",
      "🦄", "🐝", "🦋", "🌸", "🌻", "🌈", "☀️", "🌙", "⭐", "☁️", "⚡", "❄️",
    ],
  },
  {
    label: "Food & drink",
    emojis: [
      "🍎", "🍊", "🍋", "🍌", "🍉", "🍇", "🍓", "🍑", "🍍", "🍅", "🥑", "🍕", "🍔", "🍟", "🌭", "🌮",
      "🍣", "🍜", "🍿", "🍩", "🍪", "🎂", "🍫", "☕", "🍵", "🥤", "🍺", "🍷",
    ],
  },
  {
    label: "Activities & objects",
    emojis: [
      "⚽", "🏀", "🏈", "⚾", "🎾", "🏐", "🎱", "🏓", "🎮", "🎲", "🎧", "🎤", "🎸", "📚", "📝", "💻",
      "📱", "📷", "🎬", "🎨", "✏️", "📌", "🔑", "💡", "🔒", "🎁", "💰", "📅",
    ],
  },
];

function EmojiPicker({
  onPick,
  onClose,
  align = "left",
}: {
  onPick: (emoji: string) => void;
  onClose: () => void;
  align?: "left" | "right";
}) {
  const ref = useRef<HTMLDivElement>(null);

  // Same click-outside-to-close pattern used for the notification bell and
  // user menu popovers in the topbar.
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [onClose]);

  return (
    <div
      ref={ref}
      className={`scroll-slim absolute z-30 max-h-64 w-64 overflow-y-auto rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-surface)] p-2.5 shadow-[var(--shadow-card)] ${
        align === "right" ? "right-0" : "left-0"
      }`}
    >
      {EMOJI_GROUPS.map((group) => (
        <div key={group.label} className="mb-2 last:mb-0">
          <p className="mb-1 px-0.5 text-[0.65rem] font-semibold uppercase tracking-wide text-[var(--color-subtle)]">
            {group.label}
          </p>
          <div className="flex flex-wrap gap-0.5">
            {group.emojis.map((e) => (
              <button
                key={e}
                type="button"
                onClick={() => onPick(e)}
                className="grid h-8 w-8 place-items-center rounded-[var(--radius-sm)] text-lg transition hover:bg-[var(--color-surface-2)]"
                aria-label={`Insert ${e}`}
              >
                {e}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export function ChannelView({
  setId, channel, membershipId, userId, canPost, canModerate, canManageChannel, initialMessages, hasEarlier = false, members, attachments: initialAttachments,
}: Props) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [archiving, setArchiving] = useState(false);

  // Channels are soft-deleted (archived_at set) rather than hard-deleted —
  // every channel list and RLS policy already filters on archived_at is
  // null, so archiving here is enough to make the channel disappear
  // everywhere without touching its message history.
  const archiveChannel = async () => {
    if (!(await confirmDialog(`Delete #${channel.name}? Members will lose access; messages are kept but hidden.`))) return;
    setArchiving(true);
    const { error } = await supabase
      .from("channels")
      .update({ archived_at: new Date().toISOString(), archived_by: userId })
      .eq("id", channel.id);
    if (error) {
      window.alert(error.message);
      setArchiving(false);
      return;
    }
    router.push(`/s/${setId}/chat`);
    router.refresh();
  };
  const [messages, setMessages] = useState<Message[]>(initialMessages);
  const [draft, setDraft] = useState("");
  // Phones have no hover: tapping a message shows its actions.
  const [activeMsg, setActiveMsg] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [panel, setPanel] = useState<"none" | "members" | "files" | "pinned">("none");
  const [attachments, setAttachments] = useState<ChatAttachment[]>(initialAttachments);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const loadAttachmentsRef = useRef<((messageId: string) => void) | null>(null);
  const closePanel = useCallback(() => setPanel("none"), []);
  // On phones and tablets the panel opens as a sheet over the chat.
  const [isNarrow, setIsNarrow] = useState(false);
  const panelRef = useDialog<HTMLElement>(panel !== "none" && isNarrow, closePanel);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 1023px)");
    const on = () => setIsNarrow(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  useModal(isNarrow && panel !== "none", closePanel);
  const byMessage = useMemo(() => {
    const map = new Map<string, ChatAttachment[]>();
    for (const a of attachments) map.set(a.messageId, [...(map.get(a.messageId) ?? []), a]);
    return map;
  }, [attachments]);
  const [error, setError] = useState<string | null>(null);
  const [reactionPickerFor, setReactionPickerFor] = useState<string | null>(null);
  // Who reacted with what, per message: { messageId: [{ emoji, by: membershipId[] }] }.
  const [reactions, setReactions] = useState<Record<string, Array<{ emoji: string; by: string[] }>>>({});
  const loadedReactions = useRef(new Set<string>());
  const [showComposerEmoji, setShowComposerEmoji] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const nameById = useMemo(
    () => new Map(members.map((m) => [m.id, m])),
    [members],
  );

  // Scroll the message list itself (scrollIntoView would also move the page).
  const scrollToBottom = useCallback((smooth = true) => {
    const list = listRef.current;
    if (list) list.scrollTo({ top: list.scrollHeight, behavior: smooth ? "smooth" : "auto" });
    else bottomRef.current?.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "end", inline: "nearest" });
  }, []);

  useEffect(() => { scrollToBottom(false); }, [scrollToBottom]);

  // Opened from a notification (?m=<message id>): scroll to that message and
  // highlight it for a moment.
  const [flashId, setFlashId] = useState<string | null>(null);
  useEffect(() => {
    const target = new URLSearchParams(window.location.search).get("m");
    if (!target) return;
    const t = setTimeout(() => {
      const el = document.getElementById(`msg-${target}`);
      const list = listRef.current;
      if (el && list) {
        const top = el.getBoundingClientRect().top - list.getBoundingClientRect().top + list.scrollTop - list.clientHeight / 3;
        list.scrollTo({ top: Math.max(0, top), behavior: "auto" });
        setFlashId(target);
        setTimeout(() => setFlashId(null), 2400);
      }
    }, 120);
    return () => clearTimeout(t);
  }, [channel.id]);

  const loadReactions = useCallback(async (ids: string[]) => {
    const real = ids.filter((id) => !id.startsWith("temp-"));
    if (!real.length) return;
    const { data } = await supabase
      .from("message_reactions")
      .select("message_id, emoji, membership_id, created_at")
      .in("message_id", real)
      .order("created_at");
    const next: Record<string, Array<{ emoji: string; by: string[] }>> = {};
    for (const id of real) next[id] = [];
    for (const r of data ?? []) {
      const list = next[r.message_id as string];
      const hit = list.find((x) => x.emoji === r.emoji);
      if (hit) hit.by.push(r.membership_id as string);
      else list.push({ emoji: r.emoji as string, by: [r.membership_id as string] });
    }
    for (const id of real) loadedReactions.current.add(id);
    setReactions((prev) => ({ ...prev, ...next }));
  }, [supabase]);
  const loadReactionsRef = useRef(loadReactions);
  loadReactionsRef.current = loadReactions;

  // Load reactions for messages that have some and haven't been loaded yet.
  useEffect(() => {
    const need = messages.filter((m) => m.reaction_count > 0 && !loadedReactions.current.has(m.id)).map((m) => m.id);
    for (let i = 0; i < need.length; i += 150) void loadReactions(need.slice(i, i + 150));
  }, [messages, loadReactions]);

  /* Realtime */
  useEffect(() => {
    const ch = supabase
      .channel(`messages:${channel.id}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages", filter: `channel_id=eq.${channel.id}` },
        (payload) => {
          const row = payload.new as Message;
          setMessages((prev) => (prev.some((m) => m.id === row.id) ? prev : [...prev, row]));
          scrollToBottom();
          if (row.kind === "file" || row.kind === "image") {
            // Attachments are saved just after the message; give them a moment.
            setTimeout(() => loadAttachmentsRef.current?.(row.id), 1500);
          }
        },
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "messages", filter: `channel_id=eq.${channel.id}` },
        (payload) => {
          const row = payload.new as Message;
          setMessages((prev) => {
            const before = prev.find((m) => m.id === row.id);
            // Someone reacted or took a reaction back: fetch who, for that message.
            if (before && before.reaction_count !== row.reaction_count) void loadReactionsRef.current([row.id]);
            if ((payload.new as { deleted_at?: string | null }).deleted_at) return prev.filter((m) => m.id !== row.id);
            return prev.map((m) => (m.id === row.id ? { ...m, ...row } : m));
          });
        },
      )
      .on(
        "postgres_changes",
        // Supabase can't filter delete events by channel (a deleted row only carries
        // its id), so listen to all of them and drop the ones on screen here.
        { event: "DELETE", schema: "public", table: "messages" },
        (payload) => {
          const id = (payload.old as { id?: string } | null)?.id;
          if (!id) return;
          setMessages((prev) => (prev.some((m) => m.id === id) ? prev.filter((m) => m.id !== id) : prev));
          setAttachments((prev) => (prev.some((a) => a.messageId === id) ? prev.filter((a) => a.messageId !== id) : prev));
        },
      )
      .subscribe();

    return () => { supabase.removeChannel(ch); };
  }, [channel.id, supabase, scrollToBottom]);

  /* Mark read on mount and when new messages land. Then tell the rest of the
     app (channel list, icon badge) and, the first time for this channel,
     refresh the menu counts so the Chat badge clears once you've read it. */
  const refreshedFor = useRef<string | null>(null);
  useEffect(() => {
    supabase
      .from("channel_members")
      .update({ last_read_at: new Date().toISOString() })
      .eq("channel_id", channel.id)
      .eq("membership_id", membershipId)
      .then(({ error }) => {
        if (error) return;
        window.dispatchEvent(new Event("sethub:read"));
        if (refreshedFor.current !== channel.id) {
          refreshedFor.current = channel.id;
          router.refresh();
        }
      });
  }, [channel.id, membershipId, messages.length, supabase, router]);

  const loadAttachments = useCallback(async (messageId: string) => {
    const { data } = await supabase
      .from("message_attachments")
      .select("id, message_id, kind, file_name, mime_type, byte_size, storage_path, created_at")
      .eq("message_id", messageId);
    if (!data?.length) return;
    const { data: urls } = await supabase.storage
      .from("messages")
      .createSignedUrls(data.map((a) => a.storage_path as string), 3600);
    const urlFor = new Map((urls ?? []).map((u) => [u.path, u.signedUrl]));
    const rows: ChatAttachment[] = data.map((a) => ({
      id: a.id as string,
      messageId: a.message_id as string,
      kind: a.kind as string,
      name: a.file_name as string,
      mime: a.mime_type as string | null,
      size: a.byte_size as number | null,
      path: a.storage_path as string,
      createdAt: a.created_at as string,
      url: urlFor.get(a.storage_path as string) ?? null,
    }));
    setAttachments((prev) => [...rows.filter((r) => !prev.some((p) => p.id === r.id)), ...prev]);
  }, [supabase]);
  loadAttachmentsRef.current = loadAttachments;

  /* Older messages, 50 at a time, keeping the reader's place in the list. */
  const [earlier, setEarlier] = useState<"idle" | "loading" | "none">(hasEarlier ? "idle" : "none");
  const loadEarlier = async () => {
    const oldest = messages.find((m) => !m.id.startsWith("temp-"));
    if (!oldest || earlier === "loading") return;
    setEarlier("loading");
    const { data } = await supabase
      .from("messages")
      .select("id, body, created_at, edited_at, is_pinned, reaction_count, author_id, membership_id, kind, profiles!messages_author_id_fkey ( display_name, avatar_url )")
      .eq("channel_id", channel.id)
      .is("deleted_at", null)
      .lt("created_at", oldest.created_at)
      .order("created_at", { ascending: false })
      .limit(50);
    const rows = (data ?? []).slice().reverse().map((m) => {
      const p = (Array.isArray(m.profiles) ? m.profiles[0] : m.profiles) as { display_name: string | null; avatar_url: string | null } | null;
      return {
        id: m.id as string, body: m.body as string | null, created_at: m.created_at as string,
        edited_at: m.edited_at as string | null, is_pinned: m.is_pinned as boolean,
        reaction_count: m.reaction_count as number, author_id: m.author_id as string | null,
        membership_id: m.membership_id as string | null, kind: m.kind as string,
        author_name: p?.display_name ?? null, author_avatar: p?.avatar_url ?? null,
      } as Message;
    });
    const el = listRef.current;
    const before = el ? el.scrollHeight - el.scrollTop : 0;
    setMessages((prev) => [...rows.filter((r) => !prev.some((x) => x.id === r.id)), ...prev]);
    requestAnimationFrame(() => { if (el) el.scrollTop = el.scrollHeight - before; });
    rows.filter((r) => r.kind === "file" || r.kind === "image").forEach((r) => void loadAttachments(r.id));
    setEarlier(rows.length < 50 ? "none" : "idle");
  };

  const addFiles = (list: FileList | null) => {
    if (!list?.length) return;
    setError(null);
    const next = [...pendingFiles];
    for (const f of Array.from(list)) {
      if (f.size > MAX_FILE_MB * 1024 * 1024) { setError(`${f.name} is over ${MAX_FILE_MB} MB.`); continue; }
      if (next.length >= MAX_FILES) { setError(`You can attach up to ${MAX_FILES} files at a time.`); break; }
      next.push(f);
    }
    setPendingFiles(next);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const send = async () => {
    const body = draft.trim();
    const files = pendingFiles;
    if ((!body && !files.length) || sending) return;
    setSending(true);
    setError(null);

    const kind = files.length ? (files.every((f) => f.type.startsWith("image/")) ? "image" : "file") : "text";
    const optimistic: Message = {
      id: `temp-${Date.now()}`,
      body: body || null,
      created_at: new Date().toISOString(),
      edited_at: null,
      is_pinned: false,
      reaction_count: 0,
      author_id: userId,
      membership_id: membershipId,
      kind,
    };
    setMessages((prev) => [...prev, optimistic]);
    setDraft("");
    setPendingFiles([]);
    scrollToBottom();

    const restore = (message: string) => {
      setMessages((prev) => prev.filter((m) => m.id !== optimistic.id));
      setDraft(body);
      setPendingFiles(files);
      setError(message);
      setSending(false);
    };

    // Upload first, so a failed upload doesn't leave an empty message behind.
    const uploaded: Array<{ path: string; file: File; type: string; size: number }> = [];
    for (const file of files) {
      // Photos are resized on the device first; other files go up as they are.
      const shrunk = file.type.startsWith("image/") ? await shrinkImage(file) : null;
      const ext = shrunk?.changed ? shrunk.ext : (file.name.split(".").pop() || "bin").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 6) || "bin";
      const path = `${setId}/${channel.id}/${crypto.randomUUID()}.${ext}`;
      const { error: upErr } = await supabase.storage.from("messages").upload(path, shrunk?.changed ? shrunk.blob : file, {
        contentType: shrunk?.changed ? shrunk.type : file.type || "application/octet-stream",
        upsert: false,
        cacheControl: "31536000",
      });
      if (upErr) {
        if (uploaded.length) await supabase.storage.from("messages").remove(uploaded.map((u) => u.path));
        restore(`Couldn't upload ${file.name}: ${upErr.message}`);
        return;
      }
      uploaded.push({
        path, file,
        type: shrunk?.changed ? shrunk.type : file.type,
        size: shrunk?.changed ? shrunk.blob.size : file.size,
      });
    }

    const { data, error: err } = await supabase
      .from("messages")
      .insert({
        channel_id: channel.id,
        membership_id: membershipId,
        author_id: userId,
        body: body || null,
        body_plain: body || files.map((f) => f.name).join(", "),
        kind,
      })
      .select("id, body, created_at, edited_at, is_pinned, reaction_count, author_id, membership_id, kind")
      .single();

    if (err || !data) {
      if (uploaded.length) await supabase.storage.from("messages").remove(uploaded.map((u) => u.path));
      restore(err?.message ?? "Couldn't send the message.");
      return;
    }
    setMessages((prev) => prev.map((m) => (m.id === optimistic.id ? (data as Message) : m)));

    if (uploaded.length) {
      const { error: attErr } = await supabase.from("message_attachments").insert(
        uploaded.map(({ path, file, type, size }) => ({
          message_id: data.id,
          channel_id: channel.id,
          kind: file.type.startsWith("image/") ? "image" : "document",
          storage_path: path,
          file_name: file.name.slice(0, 200),
          mime_type: type || null,
          byte_size: size,
          uploaded_by: userId,
        })),
      );
      if (attErr) setError(`Message sent, but the files couldn't be attached: ${attErr.message}`);
      else await loadAttachments(data.id as string);
    }
    setSending(false);
  };

  // Tap an emoji to add your reaction; tap it again to take it back.
  const react = async (messageId: string, emoji: string) => {
    if (messageId.startsWith("temp-")) return;
    const current = reactions[messageId] ?? [];
    const mine = current.find((r) => r.emoji === emoji)?.by.includes(membershipId);
    // Show it straight away; the database confirms (and other members see it) a moment later.
    setReactions((prev) => {
      const list = (prev[messageId] ?? []).map((r) => ({ ...r, by: [...r.by] }));
      const hit = list.find((r) => r.emoji === emoji);
      if (mine && hit) hit.by = hit.by.filter((id) => id !== membershipId);
      else if (hit) hit.by.push(membershipId);
      else list.push({ emoji, by: [membershipId] });
      return { ...prev, [messageId]: list.filter((r) => r.by.length) };
    });
    const { error: err } = mine
      ? await supabase.from("message_reactions").delete()
          .eq("message_id", messageId).eq("membership_id", membershipId).eq("emoji", emoji)
      : await supabase.from("message_reactions").insert({ message_id: messageId, membership_id: membershipId, emoji });
    if (err && !/duplicate/i.test(err.message)) setError("Couldn't save that reaction. Try again.");
    void loadReactions([messageId]);
  };

  // Inserts an emoji at the composer's current cursor position (falling back
  // to appending it) rather than always tacking it onto the end of the draft.
  const insertEmoji = (emoji: string) => {
    const el = textareaRef.current;
    if (!el) {
      setDraft((d) => d + emoji);
      return;
    }
    const start = el.selectionStart ?? draft.length;
    const end = el.selectionEnd ?? draft.length;
    const next = draft.slice(0, start) + emoji + draft.slice(end);
    setDraft(next);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + emoji.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const togglePin = async (m: Message) => {
    await supabase
      .from("messages")
      .update({ is_pinned: !m.is_pinned, pinned_at: m.is_pinned ? null : new Date().toISOString() })
      .eq("id", m.id);
  };

  const [reportFor, setReportFor] = useState<Message | null>(null);

  const remove = async (m: Message) => {
    if (!(await confirmDialog(m.author_id === userId ? "Delete this message?" : "Remove this message for everyone? This can't be undone."))) return;
    const paths = (byMessage.get(m.id) ?? []).map((a) => a.path);
    const { data: gone, error: delErr } = await supabase.from("messages").delete().eq("id", m.id).select("id");
    if (delErr) { setError(delErr.message); return; }
    if (!gone?.length) { setError("That message couldn't be deleted. Only its author or a moderator can delete it."); return; }
    if (paths.length) await supabase.storage.from("messages").remove(paths);
    setMessages((prev) => prev.filter((x) => x.id !== m.id));
    setAttachments((prev) => prev.filter((a) => a.messageId !== m.id));
  };

  const pinned = messages.filter((m) => m.is_pinned);
  const Icon = channel.is_announcement ? IconMegaphone : channel.visibility === "private" ? IconLock : IconHash;

  /* Group consecutive messages from the same author within 5 minutes. */
  const grouped: Array<{ date: string; items: Array<{ message: Message; showHeader: boolean }> }> = [];
  let lastDate = "";
  let prev: Message | null = null;
  for (const m of messages) {
    const day = formatDate(m.created_at);
    if (day !== lastDate) {
      grouped.push({ date: day, items: [] });
      lastDate = day;
      prev = null;
    }
    const sameAuthor = prev?.membership_id === m.membership_id;
    const close = prev ? new Date(m.created_at).getTime() - new Date(prev.created_at).getTime() < 5 * 60_000 : false;
    grouped[grouped.length - 1].items.push({ message: m, showHeader: !(sameAuthor && close) });
    prev = m;
  }

  return (
    <div className="flex min-h-0 flex-1">
      {reportFor ? (
        <ReportDialog
          setId={setId}
          targetType="message"
          targetId={reportFor.id}
          targetLabel={`Message: “${(reportFor.body ?? "").slice(0, 60)}${(reportFor.body ?? "").length > 60 ? "…" : ""}”`}
          onClose={() => setReportFor(null)}
        />
      ) : null}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Header */}
        <header className="flex items-center gap-2 border-b border-[var(--color-line)] px-3 py-3 sm:gap-3 sm:px-6">
          <Link href={`/s/${setId}/chat`} className="btn btn-quiet btn-icon shrink-0 sm:hidden" aria-label="Back to channels">
            <IconChevron size={17} className="rotate-180" />
          </Link>
          <Icon size={20} className="shrink-0 text-[var(--color-brand-dark)]" />
          <div className="min-w-0 flex-1">
            <h1 className="truncate font-display text-[1.02rem] font-semibold leading-tight">{channel.name}</h1>
            <p className="truncate text-xs text-[var(--color-subtle)]">
              {plural(channel.member_count, "member")}
              {channel.department_name ? ` · ${channel.department_name}` : ""}
              {channel.topic ? <span className="hidden sm:inline">{` · ${channel.topic}`}</span> : null}
            </p>
          </div>
          <div className="flex shrink-0 gap-0 sm:gap-1">
            <ChannelNotifyMenu channelId={channel.id} membershipId={membershipId} />
            <button
              onClick={() => setPanel(panel === "pinned" ? "none" : "pinned")}
              data-active={panel === "pinned"}
              className="btn btn-quiet btn-icon hidden sm:inline-flex" aria-label="Pinned messages"
            >
              <IconPin size={17} />
            </button>
            <button
              onClick={() => setPanel(panel === "files" ? "none" : "files")}
              className="btn btn-quiet btn-icon hidden sm:inline-flex" aria-label="Channel files"
            >
              <IconDocument size={17} />
            </button>
            <button
              onClick={() => setPanel(panel === "members" ? "none" : "members")}
              className="btn btn-quiet btn-icon" aria-label="Channel members"
            >
              <IconPeople size={17} />
            </button>
            {canManageChannel && !channel.is_default ? (
              <button
                onClick={archiveChannel}
                disabled={archiving}
                className="btn btn-quiet btn-icon text-[var(--color-critical-ink)] hover:bg-[var(--color-critical-soft)]"
                aria-label="Delete channel"
              >
                <IconClose size={17} />
              </button>
            ) : null}
          </div>
        </header>

        {/* Messages */}
        <div ref={listRef} className="scroll-slim min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6">
          {messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <span className="grid h-14 w-14 place-items-center rounded-full bg-[var(--color-brand-soft)] text-[var(--color-brand-dark)]">
                <Icon size={26} />
              </span>
              <h2 className="t-h3 mt-4">This is the beginning of #{channel.name}</h2>
              <p className="mt-1.5 max-w-sm text-sm text-[var(--color-muted)]">
                {channel.topic ?? "Say something to get the conversation going."}
              </p>
            </div>
          ) : (
            <>
            {earlier !== "none" ? (
              <div className="mb-2 flex justify-center">
                <button type="button" onClick={loadEarlier} disabled={earlier === "loading"} className="btn btn-ghost btn-sm">
                  {earlier === "loading" ? <><Spinner /> Loading…</> : "Load earlier messages"}
                </button>
              </div>
            ) : null}
            {grouped.map((day) => (
              <div key={day.date}>
                <div className="my-5 flex items-center gap-3">
                  <span className="h-px flex-1 bg-[var(--color-line)]" />
                  <span className="chip">{day.date}</span>
                  <span className="h-px flex-1 bg-[var(--color-line)]" />
                </div>
                {day.items.map(({ message: m, showHeader }) => {
                  const author = m.membership_id ? nameById.get(m.membership_id) : null;
                  const mine = m.author_id === userId;
                  return (
                    <div
                      key={m.id}
                      id={`msg-${m.id}`}
                      data-flash={flashId === m.id ? "true" : undefined}
                      tabIndex={0}
                      onClick={(e) => {
                        if ((e.target as HTMLElement).closest("a,button,img,input,textarea")) return;
                        setActiveMsg((cur) => (cur === m.id ? null : m.id));
                      }}
                      onKeyDown={(e) => {
                        // Keyboard users open the message's actions with Enter, close with Escape.
                        if (e.target !== e.currentTarget) {
                          if (e.key === "Escape") { setActiveMsg(null); e.currentTarget.focus(); }
                          return;
                        }
                        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setActiveMsg((cur) => (cur === m.id ? null : m.id)); }
                        if (e.key === "Escape") setActiveMsg(null);
                      }}
                      className={`group relative -mx-2 flex gap-3 rounded-[var(--radius-sm)] px-2 py-1 outline-none transition hover:bg-[var(--color-surface-2)] focus-visible:ring-2 focus-visible:ring-[var(--color-brand)] ${
                        showHeader ? "mt-3" : ""
                      } ${flashId === m.id ? "bg-[var(--color-brand-soft)] ring-2 ring-[var(--color-brand)]" : ""}`}
                    >
                      <div className="w-9 shrink-0">
                        {showHeader ? (
                          <Avatar name={author?.name ?? m.author_name} src={author?.avatar ?? m.author_avatar} size={36} href={author ? `/s/${setId}/people/${m.membership_id}` : null} />
                        ) : (
                          <span className="mt-1 block text-center text-[0.6rem] text-transparent group-hover:text-[var(--color-subtle)]">
                            {formatTime(m.created_at).replace(/\s?[AP]M/i, "")}
                          </span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        {showHeader ? (
                          <div className="flex flex-wrap items-baseline gap-2">
                            <PersonLink href={author ? `/s/${setId}/people/${m.membership_id}` : null} className="font-display text-[0.92rem] font-semibold">
                              {author?.name ?? m.author_name ?? "Member"}
                            </PersonLink>
                            <span className="text-[0.7rem] text-[var(--color-subtle)]">
                              {formatTime(m.created_at)}
                            </span>
                            {m.is_pinned ? <Badge icon="pin">Pinned</Badge> : null}
                          </div>
                        ) : null}
                        {m.body ? (
                          <p className="whitespace-pre-wrap break-words text-[0.94rem] leading-relaxed text-[var(--color-ink-2)]">
                            <Linkify text={m.body} />
                            {m.edited_at ? (
                              <span className="ml-1.5 text-[0.7rem] text-[var(--color-subtle)]">(edited)</span>
                            ) : null}
                          </p>
                        ) : null}
                        <MessageAttachments items={byMessage.get(m.id) ?? []} pending={m.id.startsWith("temp-") && m.kind !== "text"} />
                        {(reactions[m.id] ?? []).length ? (
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            {(reactions[m.id] ?? []).map((r) => {
                              const mineR = r.by.includes(membershipId);
                              const names = r.by.map((id) => (id === membershipId ? "You" : nameById.get(id)?.name ?? "A member"));
                              return (
                                <button
                                  key={r.emoji}
                                  type="button"
                                  onClick={() => react(m.id, r.emoji)}
                                  title={`${names.join(", ")} reacted ${r.emoji}`}
                                  aria-label={`${r.emoji} ${r.by.length}: ${names.join(", ")}. ${mineR ? "Tap to remove yours" : "Tap to add yours"}`}
                                  aria-pressed={mineR}
                                  className={`inline-flex min-h-7 items-center gap-1 rounded-full border px-2 py-0.5 text-[0.8rem] transition ${
                                    mineR
                                      ? "border-[var(--color-brand)] bg-[var(--color-brand-soft)] font-semibold text-[var(--color-brand-deep)]"
                                      : "border-[var(--color-line)] bg-[var(--color-surface)] text-[var(--color-muted)] hover:border-[var(--color-line-strong)]"
                                  }`}
                                >
                                  <span aria-hidden="true">{r.emoji}</span>
                                  <span className="tabular">{r.by.length}</span>
                                </button>
                              );
                            })}
                          </div>
                        ) : null}
                      </div>

                      {/* Hover actions */}
                      <div className={`absolute -top-3 right-2 ${activeMsg === m.id ? "flex" : "hidden"} group-focus-within:flex items-center gap-0.5 rounded-[var(--radius-pill)] border border-[var(--color-line)] bg-[var(--color-surface)] px-1 py-0.5 shadow-[var(--shadow-card)] group-hover:flex`}>
                        {QUICK_REACTIONS.slice(0, 3).map((e) => (
                          <button
                            key={e}
                            onClick={() => react(m.id, e)}
                            className="rounded-full px-1.5 py-0.5 text-sm transition hover:bg-[var(--color-surface-2)]"
                            aria-label={`React ${e}`}
                          >
                            {e}
                          </button>
                        ))}
                        <button
                          onClick={() => setReactionPickerFor(reactionPickerFor === m.id ? null : m.id)}
                          className="rounded-full px-1.5 py-0.5 text-sm text-[var(--color-subtle)] transition hover:bg-[var(--color-surface-2)] hover:text-[var(--color-ink)]"
                          aria-label="More reactions"
                        >
                          +
                        </button>
                        {canModerate ? (
                          <button
                            onClick={() => togglePin(m)}
                            className="rounded-full p-1 text-[var(--color-subtle)] transition hover:bg-[var(--color-surface-2)] hover:text-[var(--color-ink)]"
                            aria-label={m.is_pinned ? "Unpin" : "Pin"}
                          >
                            <IconPin size={14} />
                          </button>
                        ) : null}
                        {!mine ? (
                          <button
                            onClick={() => setReportFor(m)}
                            className="rounded-full px-1.5 py-0.5 text-[0.7rem] font-semibold text-[var(--color-subtle)] transition hover:bg-[var(--color-surface-2)] hover:text-[var(--color-ink)]"
                            aria-label="Report message"
                          >
                            Report
                          </button>
                        ) : null}
                        {mine || canModerate ? (
                          <button
                            onClick={() => remove(m)}
                            className="rounded-full p-1 text-[var(--color-subtle)] transition hover:bg-[var(--color-critical-soft)] hover:text-[var(--color-critical-ink)]"
                            aria-label="Delete message"
                          >
                            <IconClose size={14} />
                          </button>
                        ) : null}
                      </div>
                      {reactionPickerFor === m.id ? (
                        <div className="absolute right-2 top-6 z-30">
                          <EmojiPicker
                            align="right"
                            onPick={(e) => {
                              react(m.id, e);
                              setReactionPickerFor(null);
                            }}
                            onClose={() => setReactionPickerFor(null)}
                          />
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            ))}
            </>
          )}
          <div ref={bottomRef} />
        </div>

        {/* Composer */}
        <div className="chat-composer relative border-t border-[var(--color-line)] px-4 pb-3.5 pt-3.5 sm:px-6">
          {error ? (
            <p className="mb-2 text-xs text-[var(--color-critical-ink)]">{error}</p>
          ) : null}
          {canPost && pendingFiles.length ? (
            <ul className="mb-2 flex flex-wrap gap-1.5">
              {pendingFiles.map((f, i) => (
                <li key={`${f.name}-${i}`} className="chip max-w-full">
                  {f.type.startsWith("image/") ? <span aria-hidden="true">🖼️</span> : <IconDocument size={13} />}
                  <span className="max-w-[12rem] truncate">{f.name}</span>
                  <span className="text-[var(--color-subtle)]">{fileSize(f.size)}</span>
                  <button
                    type="button"
                    onClick={() => setPendingFiles((prev) => prev.filter((_, j) => j !== i))}
                    className="ml-0.5 rounded-full p-0.5 hover:bg-[var(--color-line)]"
                    aria-label={`Remove ${f.name}`}
                  >
                    <IconClose size={12} />
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          {canPost ? (
            <div className="flex items-end gap-2 rounded-[var(--radius-lg)] border border-[var(--color-line-strong)] bg-[var(--color-surface)] p-2 focus-within:border-[var(--color-brand)] focus-within:shadow-[0_0_0_4px_rgba(8,152,160,0.11)]">
              <button
                type="button"
                onClick={() => setShowComposerEmoji((v) => !v)}
                className="btn btn-quiet btn-icon shrink-0 text-lg"
                aria-label="Insert emoji"
              >
                🙂
              </button>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                className="sr-only"
                id={`chat-file-${channel.id}`}
                accept="image/*,application/pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip"
                onChange={(e) => addFiles(e.target.files)}
              />
              <label
                htmlFor={`chat-file-${channel.id}`}
                className="btn btn-quiet btn-icon shrink-0 cursor-pointer"
                title="Attach photos or files"
              >
                <span className="sr-only">Attach photos or files</span>
                <IconUpload size={17} />
              </label>
              <textarea
                aria-label={`Message #${channel.name}`}
                onPaste={(e) => {
                  if (e.clipboardData.files.length) {
                    e.preventDefault();
                    addFiles(e.clipboardData.files);
                  }
                }}
                ref={textareaRef}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    send();
                  }
                }}
                maxLength={LIMITS.chat}
                rows={1}
                placeholder={channel.name.length > 16 ? "Write a message…" : `Message #${channel.name}`}
                className="max-h-40 min-h-[2.4rem] flex-1 resize-none bg-transparent px-2 py-1.5 text-[0.94rem] outline-none placeholder:text-[var(--color-subtle)]"
              />
              <button
                onClick={send}
                disabled={(!draft.trim() && !pendingFiles.length) || sending}
                className="btn btn-primary btn-icon shrink-0"
                aria-label="Send message"
              >
                {sending ? <Spinner /> : <IconSend size={17} />}
              </button>
            </div>
          ) : (
            <p className="rounded-[var(--radius-sm)] bg-[var(--color-surface-2)] px-4 py-3 text-center text-sm text-[var(--color-muted)]">
              {channel.is_announcement
                ? "This channel is for official announcements."
                : "You can read this channel, but not post in it."}
            </p>
          )}
          {showComposerEmoji ? (
            <div className="absolute bottom-full left-4 z-30 mb-2">
              <EmojiPicker onPick={insertEmoji} onClose={() => setShowComposerEmoji(false)} />
            </div>
          ) : null}
          <CharCount quiet length={draft.length} max={LIMITS.chat} />
          <p className="chat-hint mt-1.5 text-center text-[0.68rem] text-[var(--color-subtle)]">
            <span className="hidden sm:inline">Enter to send · Shift + Enter for a new line · </span>Photos and files up to {MAX_FILE_MB} MB
          </p>
        </div>
      </div>

      {/* Side panel: beside the chat on large screens, a sheet over it on phones */}
      {panel !== "none" && !isNarrow ? (
        <aside className="flex w-[17rem] shrink-0 flex-col border-l border-[var(--color-line)] bg-[var(--color-canvas-2)]">
          <div className="flex items-center justify-between gap-2 border-b border-[var(--color-line)] px-3 py-2.5">
            {/* Switch between panels here (on phones the header only shows Members). */}
            <div role="tablist" aria-label="Channel details" className="flex gap-1">
              {(["members", "files", "pinned"] as const).map((k) => (
                <button
                  key={k}
                  role="tab"
                  aria-selected={panel === k}
                  onClick={() => setPanel(k)}
                  className={`chip transition ${panel === k ? "chip-brand" : ""}`}
                >
                  {k === "members" ? "Members" : k === "files" ? "Files" : "Pinned"}
                </button>
              ))}
            </div>
            <button onClick={closePanel} className="btn btn-quiet btn-icon" aria-label="Close panel">
              <IconClose size={15} />
            </button>
          </div>
          <div className="scroll-slim flex-1 overflow-y-auto p-3">
            {panel === "members" ? (
              <ChannelMembersPanel
                setId={setId}
                channelId={channel.id}
                channelName={channel.name}
                visibility={channel.visibility}
                departmentId={channel.department_id}
                linkedGroup={channel.linked_group}
                canManage={canManageChannel}
                membershipId={membershipId}
                members={members}
              />
            ) : panel === "files" ? (
              attachments.length ? (
                <ul className="space-y-1.5">
                  {attachments.map((f) => (
                    <li key={f.id}>
                      <a
                        href={f.url ?? undefined}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-2.5 rounded-[var(--radius-sm)] border border-[var(--color-line)] bg-[var(--color-surface)] p-2.5 transition hover:border-[var(--color-line-strong)]"
                      >
                        {f.kind === "image" && f.url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={f.url} alt="" className="h-10 w-10 shrink-0 rounded object-cover" />
                        ) : (
                          <span className="grid h-10 w-10 shrink-0 place-items-center rounded bg-[var(--color-brand-soft)] text-[var(--color-brand-dark)]"><IconDocument size={17} /></span>
                        )}
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">{f.name}</span>
                          <span className="block text-[0.68rem] text-[var(--color-subtle)]">{fileSize(f.size)} · {relativeTime(f.createdAt)}</span>
                        </span>
                      </a>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="px-2 py-6 text-center text-sm text-[var(--color-subtle)]">
                  Photos and files shared in this channel appear here.
                </p>
              )
            ) : pinned.length ? (
              <ul className="space-y-1.5">
                {pinned.map((m) => (
                  <li key={m.id} className="rounded-[var(--radius-sm)] border border-[var(--color-line)] bg-[var(--color-surface)] p-3">
                    <p className="line-clamp-3 break-words text-sm leading-relaxed">{m.body ? <Linkify text={m.body} /> : null}</p>
                    <p className="mt-1.5 text-[0.68rem] text-[var(--color-subtle)]">
                      {relativeTime(m.created_at)}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-2 py-6 text-center text-sm text-[var(--color-subtle)]">
                Pin the decisions worth keeping and they will show up here.
              </p>
            )}
          </div>
        </aside>
      ) : null}
      {panel !== "none" && isNarrow ? (
        <Portal>
          <div className="fixed inset-0 z-[70] flex justify-end">
            <button type="button" tabIndex={-1} aria-label="Close panel" onClick={closePanel} className="absolute inset-0 bg-black/40" />
            <aside
              ref={panelRef}
              role="dialog"
              aria-modal="true"
              aria-label={panel === "members" ? "Members" : panel === "files" ? "Files" : "Pinned"}
              className="relative flex h-full w-[88vw] max-w-sm flex-col bg-[var(--color-canvas-2)] shadow-[var(--shadow-lift)]"
            >
          <div className="flex items-center justify-between gap-2 border-b border-[var(--color-line)] px-3 py-2.5">
            {/* Switch between panels here (on phones the header only shows Members). */}
            <div role="tablist" aria-label="Channel details" className="flex gap-1">
              {(["members", "files", "pinned"] as const).map((k) => (
                <button
                  key={k}
                  role="tab"
                  aria-selected={panel === k}
                  onClick={() => setPanel(k)}
                  className={`chip transition ${panel === k ? "chip-brand" : ""}`}
                >
                  {k === "members" ? "Members" : k === "files" ? "Files" : "Pinned"}
                </button>
              ))}
            </div>
            <button onClick={closePanel} className="btn btn-quiet btn-icon" aria-label="Close panel">
              <IconClose size={15} />
            </button>
          </div>
          <div className="scroll-slim flex-1 overflow-y-auto p-3">
            {panel === "members" ? (
              <ChannelMembersPanel
                setId={setId}
                channelId={channel.id}
                channelName={channel.name}
                visibility={channel.visibility}
                departmentId={channel.department_id}
                linkedGroup={channel.linked_group}
                canManage={canManageChannel}
                membershipId={membershipId}
                members={members}
              />
            ) : panel === "files" ? (
              attachments.length ? (
                <ul className="space-y-1.5">
                  {attachments.map((f) => (
                    <li key={f.id}>
                      <a
                        href={f.url ?? undefined}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-2.5 rounded-[var(--radius-sm)] border border-[var(--color-line)] bg-[var(--color-surface)] p-2.5 transition hover:border-[var(--color-line-strong)]"
                      >
                        {f.kind === "image" && f.url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={f.url} alt="" className="h-10 w-10 shrink-0 rounded object-cover" />
                        ) : (
                          <span className="grid h-10 w-10 shrink-0 place-items-center rounded bg-[var(--color-brand-soft)] text-[var(--color-brand-dark)]"><IconDocument size={17} /></span>
                        )}
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">{f.name}</span>
                          <span className="block text-[0.68rem] text-[var(--color-subtle)]">{fileSize(f.size)} · {relativeTime(f.createdAt)}</span>
                        </span>
                      </a>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="px-2 py-6 text-center text-sm text-[var(--color-subtle)]">
                  Photos and files shared in this channel appear here.
                </p>
              )
            ) : pinned.length ? (
              <ul className="space-y-1.5">
                {pinned.map((m) => (
                  <li key={m.id} className="rounded-[var(--radius-sm)] border border-[var(--color-line)] bg-[var(--color-surface)] p-3">
                    <p className="line-clamp-3 break-words text-sm leading-relaxed">{m.body ? <Linkify text={m.body} /> : null}</p>
                    <p className="mt-1.5 text-[0.68rem] text-[var(--color-subtle)]">
                      {relativeTime(m.created_at)}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-2 py-6 text-center text-sm text-[var(--color-subtle)]">
                Pin the decisions worth keeping and they will show up here.
              </p>
            )}
          </div>
            </aside>
          </div>
        </Portal>
      ) : null}
    </div>
  );
}

/** Photos as a small grid, other files as download rows. */
function MessageAttachments({ items, pending }: { items: ChatAttachment[]; pending: boolean }) {
  if (!items.length) {
    return pending ? <p className="mt-1 text-xs text-[var(--color-subtle)]">Uploading…</p> : null;
  }
  const images = items.filter((a) => a.kind === "image" && a.url);
  const others = items.filter((a) => !(a.kind === "image" && a.url));
  return (
    <div className="mt-1.5 space-y-1.5">
      {images.length ? (
        <div className={`grid max-w-md gap-1.5 ${images.length === 1 ? "grid-cols-1" : "grid-cols-2"}`}>
          {images.map((a) => (
            <a key={a.id} href={a.url!} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-surface-2)]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={a.url!} alt={a.name} loading="lazy" className={`w-full object-cover ${images.length === 1 ? "max-h-80" : "aspect-square"}`} />
            </a>
          ))}
        </div>
      ) : null}
      {others.map((a) => (
        <a
          key={a.id}
          href={a.url ?? undefined}
          target="_blank"
          rel="noopener noreferrer"
          className="flex max-w-md items-center gap-2.5 rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-surface)] p-2.5 transition hover:border-[var(--color-line-strong)]"
        >
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded bg-[var(--color-brand-soft)] text-[var(--color-brand-dark)]"><IconDocument size={16} /></span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium">{a.name}</span>
            <span className="block text-[0.7rem] text-[var(--color-subtle)]">{fileSize(a.size)}</span>
          </span>
          <IconDownload size={15} className="shrink-0 text-[var(--color-subtle)]" />
        </a>
      ))}
    </div>
  );
}
