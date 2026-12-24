"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Badge } from "@/components/ui";
import { IconBell, IconClose } from "@/components/icons";
import { relativeTime } from "@/lib/format";
import { Portal } from "@/components/portal";

interface Notification {
  id: string;
  title: string;
  body: string | null;
  href: string | null;
  read_at: string | null;
  created_at: string;
  set_id: string | null;
  priority: string;
}

/** The bell: unread count, the latest notifications, and a pop-up when one arrives. `allHref` is the full list. */
export function NotificationBell({ allHref }: { allHref: string }) {
  const [panelTop, setPanelTop] = useState(64);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Notification[]>([]);
  const [toast, setToast] = useState<{ id: string | null; title: string; body: string | null; href: string | null; at: number } | null>(null);
  const [ringing, setRinging] = useState(false);
  const router = useRouter();
  const ref = useRef<HTMLDivElement>(null);
  const unread = items.filter((n) => !n.read_at).length;

  useEffect(() => {
    const supabase = createClient();
    let mounted = true;

    const load = async () => {
      const { data } = await supabase
        .from("notifications")
        .select("id, title, body, href, read_at, created_at, set_id, priority")
        .order("created_at", { ascending: false })
        .limit(25);
      if (mounted) setItems((data ?? []) as Notification[]);
    };
    load();

    // A small pop-up when something arrives while SetHub is open. It can come
    // from the live feed or from a push the service worker received; show it
    // once, and not for the page the member is already looking at.
    const seen = new Map<string, number>();
    const announce = (n: { id?: string; title?: string; body?: string | null; href?: string | null }) => {
      if (!n.title || document.visibilityState !== "visible") return;
      const key = `${n.title}|${n.body ?? ""}`;
      const now = Date.now();
      if ((seen.get(key) ?? 0) > now - 20_000) return;
      seen.set(key, now);
      if (n.href && n.href.split("?")[0] === window.location.pathname) return;
      setToast({ id: n.id ?? null, title: n.title, body: n.body ?? null, href: n.href ?? null, at: now });
      setRinging(true);
      setTimeout(() => setRinging(false), 1300);
    };

    // iPhones drop the live connection while the app is in the background, so
    // reconnect and refresh whenever SetHub comes back to the front.
    let channel: ReturnType<typeof supabase.channel> | null = null;
    const connect = () => {
      if (channel) supabase.removeChannel(channel);
      channel = supabase
        .channel(`notifications-feed-${Date.now()}`)
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications" }, (payload) => {
          load();
          announce(payload.new as Notification);
        })
        .subscribe();
    };
    connect();
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      load();
      connect();
    };
    document.addEventListener("visibilitychange", onVisible);

    const onSwMessage = (e: MessageEvent) => {
      if (e.data?.type !== "push") return;
      load();
      announce(e.data);
    };
    navigator.serviceWorker?.addEventListener("message", onSwMessage);

    return () => {
      mounted = false;
      document.removeEventListener("visibilitychange", onVisible);
      navigator.serviceWorker?.removeEventListener("message", onSwMessage);
      if (channel) supabase.removeChannel(channel);
    };
  }, []);

  // Unread count in the browser tab title too: "(2) People · SetHub".
  useEffect(() => {
    const base = document.title.replace(/^\(\d+\+?\)\s*/, "");
    document.title = unread > 0 ? `(${unread > 9 ? "9+" : unread}) ${base}` : base;
  }, [unread]);

  // Pop-ups fade by themselves after a few seconds.
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast((cur) => (cur?.at === toast.at ? null : cur)), 7000);
    return () => clearTimeout(t);
  }, [toast]);

  const openToast = async () => {
    if (!toast) return;
    const t = toast;
    setToast(null);
    if (t.id) {
      await createClient().from("notifications").update({ read_at: new Date().toISOString() }).eq("id", t.id);
      setItems((prev) => prev.map((n) => (n.id === t.id ? { ...n, read_at: new Date().toISOString() } : n)));
    }
    if (t.href) router.push(t.href);
  };

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  const markRead = async (id: string) => {
    const at = new Date().toISOString();
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, read_at: at } : n)));
    await createClient().from("notifications").update({ read_at: at }).eq("id", id);
    window.dispatchEvent(new Event("sethub:read"));
  };

  const markAllRead = async () => {
    const supabase = createClient();
    await supabase
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .is("read_at", null);
    setItems((prev) => prev.map((n) => ({ ...n, read_at: n.read_at ?? new Date().toISOString() })));
  };

  return (
    <div ref={ref} className="relative">
      {toast ? (
        <Portal>
          <div className="fixed inset-x-3 top-[calc(env(safe-area-inset-top)+4.1rem)] z-[70] flex justify-center sm:inset-x-auto sm:right-5 sm:w-[22rem]" role="status" aria-live="polite">
            <div className="card animate-pop flex w-full items-start gap-3 p-3.5 shadow-xl">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[var(--color-brand-soft)] text-[var(--color-brand-dark)]">
                <IconBell size={17} />
              </span>
              <button type="button" onClick={openToast} className="min-w-0 flex-1 text-left">
                <span className="block text-sm font-semibold leading-snug">{toast.title}</span>
                {toast.body ? <span className="mt-0.5 line-clamp-2 block text-xs text-[var(--color-muted)]">{toast.body}</span> : null}
              </button>
              <button type="button" onClick={() => setToast(null)} className="btn btn-quiet btn-icon -mr-1 -mt-1 h-8 w-8" aria-label="Dismiss">
                <IconClose size={14} />
              </button>
            </div>
          </div>
        </Portal>
      ) : null}
      <button
        type="button"
        onClick={() => {
          // On phones the panel spans the screen just below the bell.
          const r = ref.current?.getBoundingClientRect();
          if (r) setPanelTop(Math.round(r.bottom + 8));
          setOpen((v) => !v);
        }}
        className={`btn btn-ghost btn-icon relative ${unread > 0 ? "bg-[var(--color-brand-soft)] text-[var(--color-brand-dark)]" : ""}`}
        aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}
        data-unread={unread > 0 ? "true" : undefined}
      >
        <span className={`inline-flex ${ringing ? "bell-ring" : ""}`}>
          <IconBell size={19} />
        </span>
        {unread > 0 ? (
          <span className="absolute -right-1 -top-1 grid h-[1.2rem] min-w-[1.2rem] place-items-center rounded-full bg-[var(--color-critical-fill)] px-1 text-[0.68rem] font-semibold leading-none text-white ring-2 ring-[var(--color-canvas)]">
            <span aria-hidden="true">{unread > 9 ? "9+" : unread}</span>
          </span>
        ) : null}
      </button>

      {open ? (
        <div
          style={{ ["--panel-top" as string]: `${panelTop}px` }}
          className="animate-pop fixed inset-x-3 top-[var(--panel-top)] z-50 overflow-hidden rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-surface)] shadow-[var(--shadow-lift)] sm:absolute sm:inset-x-auto sm:right-0 sm:top-[calc(100%+0.55rem)] sm:w-[22rem] sm:max-w-[calc(100vw-2rem)]"
        >
          <div className="flex items-center justify-between border-b border-[var(--color-line)] px-4 py-3">
            <p className="font-display text-sm font-semibold">Notifications</p>
            {unread > 0 ? (
              <button onClick={markAllRead} className="text-xs font-semibold text-[var(--color-brand-dark)]">
                Mark all read
              </button>
            ) : null}
          </div>
          <ul className="scroll-slim max-h-[24rem] overflow-y-auto">
            {items.length === 0 ? (
              <li className="px-4 py-10 text-center text-sm text-[var(--color-subtle)]">
                You are all caught up.
              </li>
            ) : (
              items.map((n) => (
                <li key={n.id} className="border-b border-[var(--color-line)] last:border-0">
                  <Link
                    href={n.href ?? "#"}
                    onClick={() => { setOpen(false); if (!n.read_at) void markRead(n.id); }}
                    className="block px-4 py-3 transition hover:bg-[var(--color-surface-2)]"
                  >
                    <div className="flex items-start gap-2.5">
                      {!n.read_at ? (
                        <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[var(--color-brand)]" />
                      ) : (
                        <span className="mt-1.5 h-2 w-2 shrink-0" />
                      )}
                      <div className="min-w-0">
                        <p className="text-sm font-semibold leading-snug">{n.title}</p>
                        {n.body ? (
                          <p className="mt-0.5 line-clamp-2 text-xs text-[var(--color-muted)]">{n.body}</p>
                        ) : null}
                        <p className="mt-1 text-[0.68rem] text-[var(--color-subtle)]">
                          {relativeTime(n.created_at)}
                        </p>
                      </div>
                      {n.priority === "urgent" ? <Badge tone="critical">Urgent</Badge> : null}
                    </div>
                  </Link>
                </li>
              ))
            )}
          </ul>
          <Link
            href={allHref}
            onClick={() => setOpen(false)}
            className="block border-t border-[var(--color-line)] px-4 py-2.5 text-center text-xs font-semibold text-[var(--color-brand-dark)] hover:bg-[var(--color-surface-2)]"
          >
            View all notifications
          </Link>
        </div>
      ) : null}
    </div>
  );
}
