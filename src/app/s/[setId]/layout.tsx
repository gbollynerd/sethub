import Link from "next/link";
import { VISITING } from "@/lib/nav";
import { createClient } from "@/lib/supabase/server";
import { AppBadgeSync } from "@/components/pwa/app-badge-sync";
import { resolveSetLogo } from "@/lib/set-logo";
import { can, getWorkspace, isAdmin } from "@/lib/workspace";
import { invitePromptDue } from "@/lib/invite-prompt";
import { InvitePrompt, type ShareInviteData } from "@/components/invite/share-invite";
import { Sidebar } from "@/components/shell/sidebar";
import { TopBar } from "@/components/shell/topbar";
import { KeyboardAware } from "@/components/shell/keyboard-aware";
import { BottomNav } from "@/components/shell/bottom-nav";
import { SectionTabs } from "@/components/shell/section-tabs";
import { PwaManager } from "@/components/pwa/pwa-manager";
import { PullToRefresh } from "@/components/shell/pull-to-refresh";
import { RedrawNudge } from "@/components/shell/redraw-nudge";
import { PresencePing } from "@/components/shell/presence-ping";
import { VerificationNotice } from "@/components/verification/verification-notice";
import { getAttention, navCounts } from "@/lib/attention";

export default async function SetLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ setId: string }>;
}) {
  const { setId } = await params;
  const ws = await getWorkspace(setId);
  const supabase = await createClient();

  const community = ws.communities.find((c) => c.set_id === setId)!;
  const [{ data: shareRaw }, { data: shownAt }, { data: mine }, { count: pending }, attention] = await Promise.all([
    supabase.rpc("member_share_invite", { p_set: setId }),
    supabase.rpc("my_invite_prompt_seen", { p_set: setId }),
    supabase.from("set_memberships").select("joined_at").eq("id", ws.membershipId).maybeSingle(),
    supabase.from("set_memberships").select("id", { count: "exact", head: true }).eq("set_id", setId).eq("status", "pending"),
    getAttention(setId),
  ]);
  const shareInvite = (ws.visiting ? null : shareRaw ?? null) as ShareInviteData | null;
  const canInvite = can(ws, "members.invite");
  const setLabel = `${ws.set.institution.short_name ?? ws.set.institution.name} ${ws.set.name}`;

  // Badges: chat counts unread channels; the rest count things waiting on you.
  const canApprove = ws.isOwner || can(ws, "members.approve");
  const counts = navCounts(attention, {
    dues: Number(community.outstanding) > 0 ? 1 : 0,
    pending: canApprove ? pending ?? 0 : 0,
    canApprove,
  });

  // The owner can do everything, even if a permission wasn't listed for them.
  const navPermissions = ws.isOwner
    ? [
        ...ws.permissions,
        "finance.dues_manage",
        "finance.dues_remind",
        "finance.payments_confirm",
        "finance.expenses_record",
        "finance.expenses_approve",
        "finance.export",
        "finance.statements",
      ]
    : ws.visiting ? [...ws.permissions, VISITING] : ws.permissions;

  return (
    <div className="flex min-h-dvh lg:min-h-[100lvh]">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:rounded-full focus:bg-[var(--color-inverse)] focus:px-4 focus:py-2 focus:text-[var(--color-on-inverse)]">
        Skip to content
      </a>
      <Sidebar
        setId={setId}
        communities={ws.communities}
        departments={ws.set.departments_enabled ? ws.myDepartments : []}
        departmentsEnabled={ws.set.departments_enabled}
        activeDepartmentId={null}
        counts={counts}
        canAdminister={isAdmin(ws)}
        permissions={navPermissions}
        shareInvite={shareInvite}
        canInvite={canInvite}
        setLabel={setLabel}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          setId={setId}
          setName={ws.set.name}
          institutionName={ws.set.institution.name}
          userName={ws.profile.display_name ?? ws.email}
          avatarUrl={ws.profile.avatar_url}
          shortName={ws.set.institution.short_name ?? ws.set.institution.name}
          visiting={ws.visiting}
          logoUrl={resolveSetLogo(ws.set.logo_choice, ws.set.logo_url, ws.set.institution.logo_url)}
        />
        {ws.visiting ? (
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 bg-[var(--color-tooltip)] px-4 py-2 text-sm text-white sm:px-7">
            <p><strong className="font-semibold">SetHub admin</strong> · You&apos;re not a member here, and members can&apos;t see you.</p>
            <Link href="/platform/sets?show=sets" className="font-semibold underline underline-offset-2">Back to SetHub admin</Link>
          </div>
        ) : null}
        <main id="main" tabIndex={-1} className="app-main min-w-0 flex-1 outline-none px-4 pt-5 sm:px-7 sm:pt-8 lg:pb-8">
          <SectionTabs setId={setId} counts={counts} canAdminister={isAdmin(ws)} departmentsEnabled={ws.set.departments_enabled} permissions={navPermissions} />
          <PwaManager />
          {!ws.visiting && (ws.isOwner || can(ws, "settings.manage")) ? (
            <VerificationNotice setId={setId} manager status={ws.set.status} />
          ) : null}
          {children}
        </main>
      </div>

      <KeyboardAware />
      <BottomNav
        setId={setId}
        setName={`${ws.set.institution.short_name ?? ws.set.institution.name} · ${ws.set.name}`}
        counts={counts}
        canAdminister={isAdmin(ws)}
        permissions={navPermissions}
        departmentsEnabled={ws.set.departments_enabled}
        shareInvite={shareInvite}
        canInvite={canInvite}
      />
      <AppBadgeSync />
      <RedrawNudge />
      <PullToRefresh />
      {!ws.visiting ? <PresencePing /> : null}
      {shareInvite?.prompt_on_login ? (
        <InvitePrompt
          setId={setId} invite={shareInvite} setLabel={setLabel}
          due={invitePromptDue((shownAt as string | null) ?? null, (mine?.joined_at as string | null) ?? null)}
        />
      ) : null}
    </div>
  );
}
