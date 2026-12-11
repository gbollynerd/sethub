import Link from "next/link";
import { can, getWorkspace } from "@/lib/workspace";
import { createClient } from "@/lib/supabase/server";
import { Avatar, PageHeader } from "@/components/ui";
import { Icon, IconChevron } from "@/components/icons";
import { CookieSettingsLink } from "@/components/consent/cookie-banner";

export const metadata = { title: "Settings" };
export const dynamic = "force-dynamic";

interface Row {
  href: string;
  icon: string;
  title: string;
  hint: string;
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
    { href: `${base}/settings/profile`, icon: "school", title: "My profile in this set", hint: "Nickname, class, house, hostel, prefect history" },
    { href: `/account${back}`, icon: "people", title: "Personal details", hint: "Name, photo, birthday, phone & WhatsApp, work" },
    { href: `/account${back}#privacy`, icon: "lock", title: "Privacy", hint: "Who can see your birthday, number, location…" },
    { href: `/account/notifications${back}`, icon: "bell", title: "Notifications", hint: "What you hear about, quiet hours, this device" },
    { href: `/account/business${back}`, icon: "briefcase", title: "My business", hint: "List your business in the alumni directory" },
    { href: `${base}/people/${ws.membershipId}`, icon: "globe", title: "View my profile", hint: "See what classmates see" },
  ];

  const verified = ws.set.status === "verified";
  const supabase = await createClient();
  const { data: isPlatformAdmin } = await supabase.rpc("am_platform_admin");
  const sethubAdmin: Row[] = isPlatformAdmin
    ? [{ href: "/platform", icon: "shield", title: "SetHub admin · Verify sets", hint: "Verify any set, review requests, reports and claims" }]
    : [];
  const trust: Row[] = [
    ws.isOwner
      ? { href: `${base}/settings/verification`, icon: "shield", title: "Verification", hint: verified ? "Verified by SetHub" : "Not verified yet — dues and fundraising are locked" }
      : { href: `${base}/settings/verification`, icon: "shield", title: verified ? "Verification & reports" : "Vouch for this set", hint: verified ? "Verified by SetHub · report a problem" : "Unverified — vouch for the organiser or report a problem" },
  ];

  const admin: Row[] = [
    ...(can(ws, "settings.manage") ? [{ href: `${base}/settings/set`, icon: "settings", title: "Set details", hint: "Name, motto, joining rules, departments" }] : []),
    ...(can(ws, "settings.manage") ? [{ href: `${base}/admin/automations`, icon: "sparkle", title: "Automations & links", hint: "WhatsApp group link, birthdays, welcome messages, templates" }] : []),
    ...(can(ws, "members.invite") ? [{ href: `${base}/admin/invites`, icon: "user-plus", title: "Invite links", hint: "Create links, and the link members can share" }] : []),
    ...(can(ws, "settings.manage") || ws.isOwner ? [{ href: `${base}/admin/school`, icon: "home", title: "Houses & hostels", hint: "Your school's real house and hostel names" }] : []),
    ...(can(ws, "members.approve") || can(ws, "members.remove") || can(ws, "members.suspend") ? [{ href: `${base}/admin/members`, icon: "people", title: "Members", hint: "Approve, suspend or remove members" }] : []),
    ...(can(ws, "roles.manage") || can(ws, "roles.assign") ? [{ href: `${base}/admin/roles`, icon: "shield", title: "Roles & permissions", hint: "What each role can do" }] : []),
    ...(can(ws, "exco.assign") || can(ws, "exco.manage_terms") ? [{ href: `${base}/admin/exco`, icon: "trophy", title: "EXCO", hint: "Positions, terms and who holds office" }] : []),
  ];

  return (
    <div className="mx-auto max-w-[76rem]">
      <PageHeader title="Settings" />

      <Link href={`${base}/people/${ws.membershipId}`} className="card card-hover mb-6 flex items-center gap-4 p-4">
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
