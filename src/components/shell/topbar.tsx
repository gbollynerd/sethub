"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { createClient } from "@/lib/supabase/client";
import { Avatar } from "@/components/ui";
import { IconChevronDown, IconDownload, IconLogout, IconSearch, IconSettings, IconClose, IconUserEdit } from "@/components/icons";
import { openInstallSheet } from "@/components/pwa/pwa-manager";
import { isStandaloneNow } from "@/lib/install-env";
import { LogoMark } from "@/components/brand";
import { removePushSubscription } from "@/lib/push";
import { Portal } from "@/components/portal";
import { NotificationBell } from "@/components/notifications/notification-bell";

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
          <NotificationBell allHref={`/s/${setId}/notifications`} />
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
        aria-label="Search this community"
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
            className="absolute inset-0 bg-[var(--color-scrim)] backdrop-blur-sm"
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
