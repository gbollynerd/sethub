"use client";

import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { IconHash, IconLock, IconMegaphone, IconPlus, IconSearch, IconDepartment } from "@/components/icons";
import type { ChannelRow, SetDepartment } from "@/lib/types";

export function ChannelRail({
  setId,
  channels,
  openCount = 0,
  departments,
  myDepartmentIds,
  membership,
  unread: initialUnread = {},
  canCreate,
}: {
  setId: string;
  /** Channels you can open; only General and the ones you've joined are listed. */
  channels: ChannelRow[];
  /** Open channels you haven't joined, found through "Browse open channels". */
  openCount?: number;
  departments: SetDepartment[];
  myDepartmentIds: string[];
  membership: Array<{ channelId: string; lastReadAt: string | null }>;
  /** Unread messages per channel id (others' messages since I last read). */
  unread?: Record<string, number>;
  canCreate: boolean;
}) {
  const pathname = usePathname();
  const params = useParams();
  const activeId = params?.channelId as string | undefined;
  const [filter, setFilter] = useState("");

  const joined = useMemo(() => new Set(membership.map((m) => m.channelId)), [membership]);

  // Unread counts per channel. The layout doesn't re-render as you move
  // between channels, so refresh them here: when you switch channel or come
  // back to the list, when the app returns to the foreground, and every 30s.
  const [unread, setUnread] = useState<Record<string, number>>(initialUnread);
  useEffect(() => {
    const supabase = createClient();
    let alive = true;
    const load = async () => {
      const { data, error } = await supabase.rpc("my_unread_channels", { p_set: setId });
      if (!alive || error || !data) return;
      setUnread(Object.fromEntries((data as Array<{ channel_id: string; unread: number }>).map((r) => [r.channel_id, r.unread])));
    };
    // Give the open channel a moment to mark itself read first.
    const first = window.setTimeout(load, 1500);
    const timer = window.setInterval(load, 30000);
    const onVisible = () => { if (document.visibilityState === "visible") void load(); };
    document.addEventListener("visibilitychange", onVisible);
    const onRead = () => void load();
    window.addEventListener("sethub:read", onRead);
    return () => {
      alive = false;
      window.clearTimeout(first);
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("sethub:read", onRead);
    };
  }, [setId, pathname]);
  // The channel you're reading counts as read.
  const unreadFor = (id: string, active: boolean) => (active ? 0 : unread[id] ?? 0);

  const visible = channels.filter(
    (c) =>
      // Opening a plain open channel from a link joins it, so it's listed straight away.
      (c.is_default || joined.has(c.id) || (c.id === activeId && !c.group_id)) &&
      (!filter || c.name.toLowerCase().includes(filter.toLowerCase())),
  );

  const setChannels = visible.filter((c) => !c.department_id);
  // Only the departments this person belongs to. Listing every department's
  // channels (two each, mostly locked) buried the set's own channels.
  const mine = departments.filter((d) => myDepartmentIds.includes(d.id));
  const byDepartment = mine
    .map((d) => ({ department: d, items: visible.filter((c) => c.department_id === d.id) }))
    .filter((g) => g.items.length);
  const otherDepartments = departments.length - mine.length;

  return (
    <aside
      className={`w-full shrink-0 flex-col border-r border-[var(--color-line)] bg-[var(--color-canvas-2)] sm:w-[16.5rem] ${
        activeId || /\/chat\/(new|browse)$/.test(pathname) ? "hidden sm:flex" : "flex"
      }`}
    >
      <div className="border-b border-[var(--color-line)] px-4 py-3.5">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-[1.05rem] font-semibold">Channels</h2>
          {canCreate ? (
            <Link
              href={`/s/${setId}/chat/new`}
              className="btn btn-quiet btn-icon"
              aria-label="Create channel"
            >
              <IconPlus size={17} />
            </Link>
          ) : null}
        </div>
        <div className="relative mt-3">
          <IconSearch size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-subtle)]" />
          <input
            aria-label="Filter channels"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter channels"
            className="field py-2 pl-9 text-sm"
          />
        </div>
      </div>

      <div data-nav-scroll className="scroll-slim flex-1 overflow-y-auto px-2.5 py-3">
        <Group title="Set-wide">
          {setChannels.map((c) => (
            <ChannelLink
              key={c.id}
              setId={setId}
              channel={c}
              active={activeId === c.id || pathname.endsWith(c.id)}
              unread={unreadFor(c.id, activeId === c.id || pathname.endsWith(c.id))}
            />
          ))}
          {setChannels.length === 0 ? (
            <p className="px-2 py-2 text-xs text-[var(--color-subtle)]">No channels match.</p>
          ) : null}
        </Group>

        {openCount > 0 ? (
          <Link
            href={`/s/${setId}/chat/browse`}
            data-active={pathname.endsWith("/chat/browse")}
            className="nav-item -mt-2 mb-4 w-full text-[var(--color-muted)]"
          >
            <IconSearch size={16} />
            <span className="min-w-0 flex-1 truncate">Browse open channels</span>
          </Link>
        ) : null}

        {byDepartment.map(({ department, items }) => (
          <Group key={department.id} title={department.name} accent={department.color}>
            {items.map((c) => (
              <ChannelLink
                key={c.id}
                setId={setId}
                channel={c}
                label={shortName(c.name, department)}
                active={activeId === c.id}
                unread={unreadFor(c.id, activeId === c.id)}
              />
            ))}
          </Group>
        ))}

        {departments.length ? (
          mine.length ? (
            otherDepartments > 0 ? (
              <Link
                href={`/s/${setId}/departments`}
                className="nav-item mt-1 w-full text-[var(--color-muted)]"
              >
                <IconDepartment size={16} />
                <span className="min-w-0 flex-1 truncate">Browse departments</span>
              </Link>
            ) : null
          ) : (
            <div className="mt-4 rounded-[var(--radius-md)] bg-[var(--color-surface)] p-3.5">
              <p className="flex items-center gap-2 text-xs font-semibold text-[var(--color-ink-2)]">
                <IconDepartment size={15} className="text-[var(--color-brand-dark)]" />
                Department channels
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-muted)]">
                Join your department to see its channels here.
              </p>
              <Link href={`/s/${setId}/departments`} className="btn btn-soft btn-sm mt-2.5 w-full">
                Browse departments
              </Link>
            </div>
          )
        ) : null}
      </div>
    </aside>
  );
}

/** "computer-science-general" under the Computer Science heading reads as "general". */
function shortName(name: string, department: SetDepartment) {
  const prefixes = [department.slug, department.short_name, department.name]
    .filter((p): p is string => !!p)
    .map((p) => p.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") + "-");
  const hit = prefixes.find((p) => name.toLowerCase().startsWith(p) && name.length > p.length);
  return hit ? name.slice(hit.length) : name;
}

function Group({
  title,
  children,
  accent,
  note,
}: {
  title: string;
  children: React.ReactNode;
  accent?: string | null;
  note?: string;
}) {
  return (
    <div className="mb-4">
      <p className="mb-1 flex items-center gap-2 px-2 text-[0.66rem] font-semibold uppercase tracking-[0.13em] text-[var(--color-subtle)]">
        {accent ? <span className="h-2 w-2 rounded-full" style={{ background: accent }} /> : null}
        <span className="truncate">{title}</span>
        {note ? <span className="ml-auto font-medium normal-case tracking-normal">{note}</span> : null}
      </p>
      <ul className="space-y-0.5">{children}</ul>
    </div>
  );
}

function ChannelLink({
  setId,
  channel,
  label,
  active,
  unread = 0,
}: {
  setId: string;
  channel: ChannelRow;
  label?: string;
  active: boolean;
  unread?: number;
}) {
  const Icon = channel.is_announcement ? IconMegaphone : channel.visibility === "private" ? IconLock : IconHash;
  return (
    <li>
      <Link
        href={`/s/${setId}/chat/${channel.id}`}
        data-active={active}
        className="nav-item w-full"
      >
        <Icon size={16} />
        <span className={`min-w-0 flex-1 truncate ${unread > 0 ? "font-bold text-[var(--color-ink)]" : ""}`}>{label ?? channel.name}</span>
        {unread > 0 ? (
          <span
            className="tabular grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-[var(--color-brand-fill)] px-1.5 text-[0.68rem] font-bold leading-none text-white"
            aria-label={`${unread >= 99 ? "99+" : unread} unread`}
          >
            {unread >= 99 ? "99+" : unread}
          </span>
        ) : null}
      </Link>
    </li>
  );
}
