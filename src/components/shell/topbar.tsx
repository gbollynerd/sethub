"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { createClient } from "@/lib/supabase/client";
import { Avatar, Badge } from "@/components/ui";
import { IconBell, IconChevronDown, IconDownload, IconLogout, IconSearch, IconSettings, IconClose, IconUserEdit } from "@/components/icons";
import { openInstallSheet } from "@/components/pwa/pwa-manager";
import { isStandaloneNow } from "@/lib/install-env";
import { relativeTime } from "@/lib/format";
import { LogoMark } from "@/components/brand";
import { removePushSubscription } from "@/lib/push";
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

interface SearchResults {
  members?: Array<{ id: string; display_name: string; nickname: string | null; department: string | null }>;
  channels?: Array<{ id: string; name: string; topic: string | null }>;
  messages?: Array<{ id: string; body: string; channel: string; channel_id: string; author: string }>;
  events?: Array<{ id: string; title: string; starts_at: string }>;
  documents?: Array<{ id: string; title: string; category: string }>;
  announcements?: Array<{ id: string; title: string }>;
  projects?: Array<{ id: string; title: string; status: string }>;
  businesses?: Array<{ id: string; name: string; category: string | null }>;
}

export function TopBar({
  setId,
  setName,
  institutionName,
  userName,
  avatarUrl,
  contextLabel,
  shortName,
  logoUrl = null,
  visiting = false,
}: {
  setId: string;
  setName: string;
  institutionName: string;
  userName: string;
  avatarUrl: string | null;
  contextLabel?: string;
  shortName?: string;
  /** The set's chosen logo (its own or its school's), if it has one. */
  logoUrl?: string | null;
  /** A SetHub admin who isn't a member of this set. */
  visiting?: boolean;
}) {
  return (
    <header className="sticky top-0 z-30 border-b border-[var(--color-line)] bg-[var(--color-canvas)]/88 backdrop-blur-md">
      <div className="flex items-center gap-3 px-4 py-2.5 sm:px-7 sm:py-3">
        <Link href={`/s/${setId}`} className="flex min-w-0 items-center gap-2.5 sm:hidden">
          {logoUrl ? <Avatar name={shortName ?? institutionName} src={logoUrl} size={30} /> : <LogoMark size={30} />}
          <span className="min-w-0">
            <span className="block truncate font-display text-[0.92rem] font-semibold leading-tight">
              {shortName ?? institutionName}
            </span>
            <span className="block truncate text-[0.7rem] text-[var(--color-subtle)]">{contextLabel ?? setName}</span>
          </span>
        </Link>
        <div className="hidden min-w-0 items-center gap-3 sm:flex">
          {logoUrl ? <Avatar name={shortName ?? institutionName} src={logoUrl} size={36} /> : null}
          <div className="min-w-0">
            <p className="truncate font-display text-[0.95rem] font-semibold leading-tight">
              {institutionName}
            </p>
            <p className="truncate text-xs text-[var(--color-subtle)]">
              {contextLabel ?? setName}
            </p>
          </div>
        </div>
        <div className="ml-auto flex flex-1 items-center justify-end gap-2 sm:flex-none">
          <OmniSearch setId={setId} />
          <NotificationBell setId={setId} />
          <UserMenu name={userName} avatarUrl={avatarUrl} setId={setId} visiting={visiting} />
        </div>
      </div>
    </header>
  );
}

function OmniSearch({ setId }: { setId: string }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResults>({});
  const [pending, startTransition] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setOpen(true);
      }
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 40);
  }, [open]);

  useEffect(() => {
    if (query.trim().length < 2) {
      setResults({});
      return;
    }
    const t = setTimeout(() => {
      startTransition(async () => {
        const supabase = createClient();
        const { data } = await supabase.rpc("search_set", {
          p_set_id: setId,
          p_query: query.trim(),
          p_limit: 5,
        });
        setResults((data as SearchResults) ?? {});
      });
    }, 220);
    return () => clearTimeout(t);
  }, [query, setId]);

  const groups: Array<[string, Array<{ id: string; label: string; sub?: string; href: string }>]> = [
    ["Members", (results.members ?? []).map((m) => ({
      id: m.id, label: m.display_name, sub: m.department ?? m.nickname ?? undefined,
      href: `/s/${setId}/people/${m.id}`,
    }))],
    ["Channels", (results.channels ?? []).map((c) => ({
      id: c.id, label: `#${c.name}`, sub: c.topic ?? undefined, href: `/s/${setId}/chat/${c.id}`,
    }))],
    ["Messages", (results.messages ?? []).map((m) => ({
      id: m.id, label: m.body?.slice(0, 70) ?? "", sub: `#${m.channel} · ${m.author}`,
      href: `/s/${setId}/chat/${m.channel_id}`,
    }))],
    ["Events", (results.events ?? []).map((e) => ({
      id: e.id, label: e.title, href: `/s/${setId}/events/${e.id}`,
    }))],
    ["Announcements", (results.announcements ?? []).map((a) => ({
      id: a.id, label: a.title, href: `/s/${setId}/community/announcements`,
    }))],
    ["Documents", (results.documents ?? []).map((d) => ({
      id: d.id, label: d.title, sub: d.category, href: `/s/${setId}/resources/documents`,
    }))],
    ["Projects", (results.projects ?? []).map((p) => ({
      id: p.id, label: p.title, sub: p.status, href: `/s/${setId}/projects/${p.id}`,
    }))],
    ["Businesses", (results.businesses ?? []).map((b) => ({
      id: b.id, label: b.name, sub: b.category ?? undefined, href: `/s/${setId}/people/businesses`,
    }))],
  ];
  const hasResults = groups.some(([, items]) => items.length);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex items-center gap-2 rounded-[var(--radius-pill)] border border-[var(--color-line-strong)] bg-[var(--color-surface)] px-3.5 py-2 text-sm text-[var(--color-subtle)] transition hover:border-[var(--color-ink)] hover:text-[var(--color-ink)] sm:min-w-[15rem]"
      >
        <IconSearch size={17} />
        <span className="hidden flex-1 text-left sm:block">Search this community…</span>
        <kbd className="hidden rounded border border-[var(--color-line)] bg-[var(--color-surface-2)] px-1.5 py-0.5 text-[0.66rem] font-semibold sm:block">
          ⌘K
        </kbd>
      </button>

      {open ? (
        <Portal>
<div className="text-[var(--color-ink)] fixed inset-0 z-[70] flex items-start justify-center p-4 pt-[10vh]">
          <button
            aria-label="Close search"
            className="absolute inset-0 bg-[var(--color-ink)]/40 backdrop-blur-sm"
            onClick={() => setOpen(false)}
          />
          <div className="animate-pop relative w-full max-w-xl overflow-hidden rounded-[var(--radius-xl)] border border-[var(--color-line)] bg-[var(--color-surface)] shadow-2xl">
            <div className="flex items-center gap-3 border-b border-[var(--color-line)] px-4">
              <IconSearch size={19} className="text-[var(--color-subtle)]" />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search members, messages, events, documents…"
                className="flex-1 bg-transparent py-4 text-[0.95rem] outline-none placeholder:text-[var(--color-subtle)]"
              />
              <button onClick={() => setOpen(false)} className="btn btn-quiet btn-icon" aria-label="Close">
                <IconClose size={16} />
              </button>
            </div>
            <div className="scroll-slim max-h-[55vh] overflow-y-auto p-2">
              {query.trim().length < 2 ? (
                <p className="px-3 py-8 text-center text-sm text-[var(--color-subtle)]">
                  Results only include this set.
                </p>
              ) : pending && !hasResults ? (
                <div className="space-y-2 p-2">
                  {[0, 1, 2].map((i) => <div key={i} className="skeleton h-11 w-full" />)}
                </div>
              ) : !hasResults ? (
                <p className="px-3 py-8 text-center text-sm text-[var(--color-subtle)]">
                  Nothing matched “{query}”.
                </p>
              ) : (
                groups.map(([title, items]) =>
                  items.length ? (
                    <div key={title} className="mb-2">
                      <p className="t-eyebrow px-3 py-1.5">{title}</p>
                      <ul>
                        {items.map((it) => (
                          <li key={`${title}-${it.id}`}>
                            <Link
                              href={it.href}
                              onClick={() => setOpen(false)}
                              className="block rounded-[var(--radius-sm)] px-3 py-2 transition hover:bg-[var(--color-surface-2)]"
                            >
                              <span className="block truncate text-sm font-medium">{it.label}</span>
                              {it.sub ? (
                                <span className="block truncate text-xs text-[var(--color-subtle)]">
                                  {it.sub}
                                </span>
                              ) : null}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null,
                )
              )}
            </div>
          </div>
        </div>
</Portal>
      ) : null}
    </>
  );
}

function NotificationBell({ setId }: { setId: string }) {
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
          <span className="absolute -right-1 -top-1 grid h-[1.2rem] min-w-[1.2rem] place-items-center rounded-full bg-[var(--color-critical-ink)] px-1 text-[0.68rem] font-semibold leading-none text-white ring-2 ring-[var(--color-canvas)]">
            {unread > 9 ? "9+" : unread}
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
                    onClick={() => setOpen(false)}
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
            href={`/s/${setId}/notifications`}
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

function UserMenu({ name, avatarUrl, setId, visiting }: { name: string; avatarUrl: string | null; setId: string; visiting: boolean }) {
  const [open, setOpen] = useState(false);
  const [standalone, setStandalone] = useState(true);
  useEffect(() => setStandalone(isStandaloneNow()), []);
  const ref = useRef<HTMLDivElement>(null);
  const router = useRouter();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  const signOut = async () => {
    const supabase = createClient();
    await removePushSubscription();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  };

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-1.5 rounded-[var(--radius-pill)] p-0.5 transition hover:bg-[var(--color-surface)]"
        aria-label="Account menu"
      >
        <Avatar name={name} src={avatarUrl} size={36} />
        <IconChevronDown size={14} className="hidden text-[var(--color-subtle)] sm:block" />
      </button>

      {open ? (
        <div className="animate-pop absolute right-0 top-[calc(100%+0.55rem)] z-50 w-56 overflow-hidden rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-surface)] p-1.5 shadow-[var(--shadow-lift)]">
          <div className="px-3 py-2">
            <p className="truncate text-sm font-semibold">{name}</p>
            <p className="text-xs text-[var(--color-subtle)]">Global SetHub account</p>
          </div>
          <div className="my-1 h-px bg-[var(--color-line)]" />
          {visiting ? (
            <Link href="/platform" onClick={() => setOpen(false)} className="nav-item w-full">
              <IconSettings size={17} /> SetHub admin
            </Link>
          ) : (
            <Link href={`/s/${setId}/settings/profile`} onClick={() => setOpen(false)} className="nav-item w-full">
              <IconUserEdit size={17} /> Edit my set profile
            </Link>
          )}
          <Link href={`/s/${setId}/settings`} onClick={() => setOpen(false)} className="nav-item w-full">
            <IconSettings size={17} /> All settings
          </Link>
          <Link href="/app?switch=1" onClick={() => setOpen(false)} className="nav-item w-full">
            <IconChevronDown size={17} className="-rotate-90" /> All communities
          </Link>
          {!standalone ? (
            <button type="button" onClick={() => { setOpen(false); openInstallSheet(); }} className="nav-item w-full">
              <IconDownload size={17} /> Get the app
            </button>
          ) : null}
          <div className="my-1 h-px bg-[var(--color-line)]" />
          <button onClick={signOut} className="nav-item w-full text-[var(--color-critical-ink)]">
            <IconLogout size={17} /> Sign out
          </button>
        </div>
      ) : null}
    </div>
  );
}
