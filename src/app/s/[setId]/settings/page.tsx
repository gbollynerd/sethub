import Link from "next/link";
import { can, getWorkspace } from "@/lib/workspace";
import { createClient } from "@/lib/supabase/server";
import { Avatar, PageHeader } from "@/components/ui";
import { Icon, IconChevron } from "@/components/icons";
import { CookieSettingsLink } from "@/components/consent/cookie-banner";
import { getAttention, platformTotal } from "@/lib/attention";

export const metadata = { title: "Settings" };
export const dynamic = "force-dynamic";

interface Row {
  href: string;
  icon: string;
  title: string;
  hint: string;
  /** Items waiting for you here, shown as a count like the menu's. */
  badge?: number;
}

function Group({ title, rows }: { title: string; rows: Row[] }) {
  if (!rows.length) return null;
  return (
    <section className="mb-6">
      <p className="t-eyebrow mb-2 px-1">{title}</p>
      <ul className="card divide-y divide-[var(--color-line)] overflow-hidden p-0">
        {rows.map((r) => (
          <li key={r.href}>
            <Link href={r.href} className="flex items-center gap-3.5 px-4 py-3.5 transition hover:bg-[var(--color-surface-2)]">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[var(--radius-sm)] bg-[var(--color-brand-soft)] text-[var(--color-brand-dark)]">
                <Icon name={r.icon} size={18} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">{r.title}</span>
                <span className="block truncate text-xs text-[var(--color-muted)]">{r.hint}</span>
              </span>
              {r.badge && r.badge > 0 ? (
                <span
                  className="tabular grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-[var(--color-brand-strong)] px-1.5 text-[0.66rem] font-semibold text-white"
                  aria-label={`${r.badge} waiting`}
                >
                  {r.badge > 99 ? "99+" : r.badge}
                </span>
              ) : null}
              <IconChevron size={16} className="shrink-0 text-[var(--color-subtle)]" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * One place for every setting: your profile in this set, your SetHub account,
 * privacy, notifications and business — plus the set's own settings for admins.
 */
export default async function SettingsHub({ params }: { params: Promise<{ setId: string }> }) {
  const { setId } = await params;
  const ws = await getWorkspace(setId);
  const base = `/s/${setId}`;
  const back = `?from=${encodeURIComponent(`${base}/settings`)}`;

  const you: Row[] = [
    ...(ws.visiting ? [] : [{ href: `${base}/settings/profile`, icon: "school" as const, title: "My profile in this set", hint: "Nickname, class, house, hostel, prefect history" }]),
    { href: `/account${back}`, icon: "people", title: "Personal details", hint: "Name, photo, birthday, phone & WhatsApp, work" },
    { href: `/account${back}#privacy`, icon: "lock", title: "Privacy", hint: "Who can see your birthday, number, location…" },
    { href: `/account/notifications${back}`, icon: "bell", title: "Notifications", hint: "What you hear about, quiet hours, this device" },
    { href: `/account/business${back}`, icon: "briefcase", title: "My business", hint: "List your business in the alumni directory" },
    ...(ws.visiting ? [] : [{ href: `${base}/people/${ws.membershipId}`, icon: "globe" as const, title: "View my profile", hint: "See what classmates see" }]),
  ];

  const verified = ws.set.status === "verified";
  const supabase = await createClient();
  const canApprove = ws.isOwner || can(ws, "members.approve");
  const [{ data: isPlatformAdmin }, attention, { count: pendingMembers }] = await Promise.all([
    supabase.rpc("am_platform_admin"),
    getAttention(setId),
    canApprove
      ? supabase.from("set_memberships").select("id", { count: "exact", head: true }).eq("set_id", setId).eq("status", "pending")
      : Promise.resolve({ count: 0 }),
  ]);
  const q = attention.platform;
  const waiting = platformTotal(q);
  const queueHint = q && waiting
    ? [
        q.verify ? `${q.verify} verification` : null,
        q.schools ? `${q.schools} school suggestion${q.schools === 1 ? "" : "s"}` : null,
        q.reports ? `${q.reports} report${q.reports === 1 ? "" : "s"}` : null,
        q.deletions ? `${q.deletions} deletion request${q.deletions === 1 ? "" : "s"}` : null,
      ].filter(Boolean).join(" · ") + " waiting"
    : "Verify any set, review requests, reports and claims";
  const sethubAdmin: Row[] = isPlatformAdmin
    ? [{ href: "/platform", icon: "shield", title: "SetHub admin", hint: queueHint, badge: waiting }]
    : [];
  const trust: Row[] = [
    ws.isOwner
      ? { href: `${base}/settings/verification`, icon: "shield", title: "Verification", hint: verified ? "Verified by SetHub" : "Not verified yet — dues and fundraising are locked" }
      : { href: `${base}/settings/verification`, icon: "shield", title: verified ? "Verification & reports" : "Vouch for this set", hint: verified ? "Verified by SetHub · report a problem" : "Unverified — vouch for the organiser or report a problem" },
  ];

  const admin: Row[] = [
    ...(can(ws, "settings.manage") ? [{ href: `${base}/settings/set`, icon: "settings", title: "Set details", hint: "Name, motto, joining rules, departments" }] : []),
    ...(can(ws, "settings.manage") ? [{ href: `${base}/admin/automations#whatsapp`, icon: "sparkle", title: "Automations & links", hint: "WhatsApp group link, birthdays, welcome messages, templates" }] : []),
    ...(can(ws, "members.invite") ? [{ href: `${base}/admin/invites`, icon: "user-plus", title: "Invite links", hint: "Create links, and the link members can share" }] : []),
    ...(can(ws, "settings.manage") || ws.isOwner ? [{ href: `${base}/admin/school`, icon: "home", title: "Houses & hostels", hint: "Your school's real house and hostel names" }] : []),
    ...(can(ws, "members.approve") || can(ws, "members.remove") || can(ws, "members.suspend") ? [{ href: `${base}/admin/members`, icon: "people", title: "Members", hint: pendingMembers ? `${pendingMembers} waiting for approval` : "Approve, suspend or remove members", badge: canApprove ? pendingMembers ?? 0 : 0 }] : []),
    ...(can(ws, "roles.manage") || can(ws, "roles.assign") ? [{ href: `${base}/admin/roles`, icon: "shield", title: "Roles & permissions", hint: "What each role can do" }] : []),
    ...(can(ws, "exco.assign") || can(ws, "exco.manage_terms") ? [{ href: `${base}/excos`, icon: "exco", title: "EXCO", hint: "Positions, terms and who holds office" }] : []),
  ];

  return (
    <div className="mx-auto max-w-[76rem]">
      <PageHeader title="Settings" />

      <Link href={ws.visiting ? `/account${back}` : `${base}/people/${ws.membershipId}`} className="card card-hover mb-6 flex items-center gap-4 p-4">
        <Avatar name={ws.profile.display_name} src={ws.profile.avatar_url} size={56} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-display text-[1.05rem] font-semibold">{ws.profile.display_name ?? "Your profile"}</span>
          <span className="block truncate text-sm text-[var(--color-muted)]">{ws.set.institution.short_name ?? ws.set.institution.name} · {ws.set.name}</span>
        </span>
        <IconChevron size={18} className="shrink-0 text-[var(--color-subtle)]" />
      </Link>

      <Group title="You" rows={you} />
      <Group title="Manage this set" rows={admin} />
      <Group title="Trust & safety" rows={trust} />
      <Group title="SetHub admin" rows={sethubAdmin} />

      <section className="mb-6">
        <p className="t-eyebrow mb-2 px-1">SetHub</p>
        <ul className="card divide-y divide-[var(--color-line)] overflow-hidden p-0">
          <li>
            <Link href="/app?switch=1" className="flex items-center gap-3.5 px-4 py-3.5 transition hover:bg-[var(--color-surface-2)]">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[var(--radius-sm)] bg-[var(--color-surface-2)] text-[var(--color-muted)]">
                <Icon name="school" size={18} />
              </span>
              <span className="min-w-0 flex-1 text-sm font-semibold">Switch community</span>
              <IconChevron size={16} className="text-[var(--color-subtle)]" />
            </Link>
          </li>
          <li>
            <CookieSettingsLink className="flex w-full items-center gap-3.5 px-4 py-3.5 text-left transition hover:bg-[var(--color-surface-2)]">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[var(--radius-sm)] bg-[var(--color-surface-2)] text-[var(--color-muted)]">
                <Icon name="lock" size={18} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">Cookie settings</span>
                <span className="block text-xs text-[var(--color-muted)]">What SetHub stores on this device</span>
              </span>
              <IconChevron size={16} className="text-[var(--color-subtle)]" />
            </CookieSettingsLink>
          </li>
        </ul>
      </section>
    </div>
  );
}
