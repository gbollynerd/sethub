import Link from "next/link";
import { after } from "next/server";
import { getMyDues } from "@/lib/my-dues";
import { getQuizBoard } from "@/lib/quiz-board";
import { PayDuesCard } from "@/components/finance/pay-dues-card";
import { WelcomeBanner } from "@/components/dashboard/welcome-banner";
import { createClient } from "@/lib/supabase/server";
import { can, getWorkspace, isAdmin, viewerHref } from "@/lib/workspace";
import { Avatar, Badge, Card, Donut, EmptyState, PersonLink, Progress, SectionHeader, StatTile, profileHref } from "@/components/ui";
import { Icon, IconArrow, IconDepartment, IconMegaphone, IconSparkle, IconWhatsapp } from "@/components/icons";
import { compactMoney, formatDate, formatTime, money, num, relativeTime, titleCase, plural } from "@/lib/format";
import type { DashboardData } from "@/lib/types";
import { Greeting } from "@/components/dashboard/greeting";
import { ActivityItem } from "@/components/activity/activity-list";
import { ProfileProgress, type ProfileStep } from "@/components/dashboard/profile-progress";
import { CelebrationsCard, type BirthdayRow } from "@/components/dashboard/celebrations-card";
import { QuizLeadersCard } from "@/components/dashboard/quiz-leaders-card";
import type { JoinOptions } from "@/components/onboarding/join-details";
import { daysUntil, readSettings } from "@/lib/set-settings";
import { VerificationNotice } from "@/components/verification/verification-notice";

export const metadata = { title: "Dashboard" };

export default async function DashboardPage({
  params,
  searchParams,
}: {
  params: Promise<{ setId: string }>;
  searchParams: Promise<{ welcome?: string }>;
}) {
  const { setId } = await params;
  const { welcome } = await searchParams;
  const ws = await getWorkspace(setId);
  const supabase = await createClient();

  const [{ data: dashboardRaw }, { data: myDepartments }, { data: me }, { data: myMembership }, { data: setRow }, { data: privateRow }, myDues, { data: bdays }, quizBoard, { data: joinLists }, { data: studentIds }] = await Promise.all([
    supabase.rpc("set_dashboard", { p_set_id: setId, p_department_id: ws.primaryDepartmentId }),
    supabase
      .from("department_memberships")
      .select("department_id, role, set_departments(id, name, color, member_count)")
      .eq("membership_id", ws.membershipId)
      .eq("status", "active"),
    supabase
      .from("profiles")
      .select("avatar_url, date_of_birth, profession, employer, city, phone")
      .eq("id", ws.userId)
      .maybeSingle(),
    supabase
      .from("set_memberships")
      .select("nickname, house_id, hostel_id, class_arm, course, profile_na")
      .eq("id", ws.membershipId)
      .maybeSingle(),
    supabase.from("sets").select("settings").eq("id", setId).maybeSingle(),
    supabase.from("set_private_settings").select("whatsapp_group_url").eq("set_id", setId).maybeSingle(),
    getMyDues(supabase, setId, ws.membershipId),
    supabase.rpc("set_birthdays", { p_set: setId, p_days: 7 }),
    getQuizBoard(supabase, setId),
    supabase.rpc("join_options", { p_set: setId }),
    supabase.rpc("member_student_ids", { p_set: setId }).eq("membership_id", ws.membershipId),
  ]);

  // The WhatsApp group link lives in a members-only table (0081), not in sets.settings.
  const settings = { ...readSettings(setRow?.settings), whatsappGroupUrl: privateRow?.whatsapp_group_url ?? "" };

  // Birthday shout-outs: the first visit of the day notifies the set (idempotent).
  // Runs after the page is sent, so nobody waits on it.
  if (settings.automations.birthdayShoutouts) {
    after(async () => {
      await supabase.rpc("celebrate_birthdays_today", { p_set: setId }).then(() => undefined, () => undefined);
    });
  }
  const birthdays = ((bdays ?? []) as BirthdayRow[]).slice(0, 8);
  const setDates = settings.automations.celebrationReminders
    ? settings.celebrations
        .map((c) => ({ ...c, days: daysUntil(c.month, c.day) }))
        .filter((c) => c.days <= 30)
        .sort((a, b) => a.days - b.days)
    : [];

  const inst = ws.set.institution;
  const accountHref = "/account";
  const setProfileHref = `/s/${setId}/settings/profile`;
  // Each chip opens the exact field (?focus=<field id>, see <FocusField>).
  const acc = (field: string) => `${accountHref}?focus=${field}`;
  const setField = (field: string) => `${setProfileHref}?focus=${field}`;
  // Only ask for what the set or school has set up, and accept "doesn't apply to me".
  const lists = (joinLists ?? {}) as Partial<JoinOptions>;
  const na = (myMembership?.profile_na ?? []) as string[];
  const steps: ProfileStep[] = [
    { key: "photo", label: "Your photo", done: Boolean(me?.avatar_url), href: acc("profile-photo"), needed: true },
    ...(ws.set.departments_enabled && lists.departments?.length ? [{ key: "department", label: "Your department", done: Boolean(ws.primaryDepartmentId), href: setField("department_id"), needed: true }] : []),
    inst.has_departments
      ? { key: "class", label: "Your course", done: Boolean(myMembership?.course), href: setField("course"), needed: true }
      : { key: "class", label: "Your class", done: Boolean(myMembership?.class_arm) || na.includes("class"), href: setField("class_arm"), needed: true },
    ...(lists.houses?.length ? [{ key: "house", label: "Your house", done: Boolean(myMembership?.house_id) || na.includes("house"), href: setField("house_id"), needed: true }] : []),
    ...(lists.hostels?.length ? [{ key: "hostel", label: "Your hostel", done: Boolean(myMembership?.hostel_id) || na.includes("hostel"), href: setField("hostel_id"), needed: true }] : []),
    { key: "student-id", label: "Your student number", done: Boolean((studentIds as unknown[] | null)?.length) || na.includes("student_id"), href: setField("student_id"), needed: true },
    { key: "birthday", label: "Add your birthday", done: Boolean(me?.date_of_birth), href: acc("date_of_birth") },
    { key: "phone", label: "Phone or WhatsApp", done: Boolean(me?.phone), href: acc("acc-phone") },
    { key: "work", label: "What you do now", done: Boolean(me?.profession || me?.employer), href: acc("profession") },
    { key: "city", label: "Where you live", done: Boolean(me?.city), href: acc("city") },
    { key: "nickname", label: "School nickname", done: Boolean(myMembership?.nickname), href: setField("nickname") },
  ];

  const d = (dashboardRaw ?? {}) as Partial<DashboardData>;
  const admin = isAdmin(ws);
  const canSeeMoney = can(ws, "finance.view");
  const firstName = ws.profile.first_name ?? "there";

  type DeptRef = { id: string; name: string; color: string | null; member_count: number };
  const departments = (myDepartments ?? [])
    .map((m) => {
      const raw = m.set_departments as unknown;
      const dep = (Array.isArray(raw) ? raw[0] : raw) as DeptRef | null;
      return dep ? { role: m.role as string, ...dep } : null;
    })
    .filter((x): x is DeptRef & { role: string } => Boolean(x?.id));

  const owes = myDues.outstanding > 0;
  // Elections still taking nominations aren't waiting for a vote.
  const toVote = !ws.visiting && (
    (d.active_elections ?? []).some((e) => e.stage === "voting" && !e.has_voted) ||
    (d.open_polls ?? []).some((p) => !p.has_voted));

  return (
    <div className="mx-auto max-w-[76rem]">
      {!(ws.isOwner || can(ws, "settings.manage")) ? (
        <VerificationNotice setId={setId} manager={false} status={ws.set.status} />
      ) : null}
      {welcome ? (
        <WelcomeBanner setId={setId} place={`${ws.set.institution.name} — ${ws.set.name}`} />
      ) : null}

      <header className="page-header mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="animate-rise">
          <h1 className="t-h1 text-balance"><Greeting />, {firstName}</h1>
          <p className="mt-2 text-[0.95rem] text-[var(--color-muted)]">
            {ws.set.name} at {ws.set.institution.name}
            {ws.myDepartments.length ? `, ${ws.myDepartments[0].name}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {settings.whatsappGroupUrl ? (
            <a href={settings.whatsappGroupUrl} target="_blank" rel="noreferrer" className="btn btn-sm bg-[#25D366] text-[#073b26] hover:bg-[#1ebe5b]">
              <IconWhatsapp size={15} /> WhatsApp group
            </a>
          ) : can(ws, "settings.manage") ? (
            <Link href={`/s/${setId}/admin/automations#whatsapp`} className="btn btn-quiet btn-sm">
              <IconWhatsapp size={15} /> Add WhatsApp group link
            </Link>
          ) : null}
          {!ws.visiting ? <Link href={`/s/${setId}/settings/profile`} className="btn btn-ghost btn-sm">
            <Icon name="user-edit" size={15} /> Edit my set profile
          </Link> : null}
          {admin ? (
            <Link href={`/s/${setId}/admin/invites`} className="btn btn-primary btn-sm">
              <Icon name="user-plus" size={15} /> Invite members
            </Link>
          ) : null}
        </div>
      </header>

      {/* Money owed comes before everything else on the dashboard. */}
      {owes ? (
        <div className="mb-7">
          <PayDuesCard
            setId={setId}
            currency={ws.set.currency}
            outstanding={myDues.outstanding}
            awaitingTotal={myDues.awaitingTotal}
            allRecorded={myDues.allRecorded}
            unpaid={myDues.unpaid}
            accounts={myDues.accounts}
            groups={myDues.groups}
            canManageAccounts={ws.isOwner || can(ws, "finance.statements")}
            recordHref={`/s/${setId}/finances/my-dues#record`}
            showDetailsLink
          />
        </div>
      ) : null}

      {!ws.visiting ? <ProfileProgress steps={steps} /> : null}

      {/* Stat row */}
      <div className="stat-grid stagger grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatTile
          label="Members" value={num(d.member_count ?? 0)} icon="people" tone="brand"
          sub={d.new_members_30d ? `${d.new_members_30d} joined this month` : "Your set directory"}
          href={`/s/${setId}/people`}
        />
        {ws.visiting ? (
          <StatTile label="Waiting to join" value={num(d.pending_members ?? 0)} icon="clock" tone="caution" sub="People asking to join" href={`/s/${setId}/admin/members`} />
        ) : <StatTile
          label="Your dues"
          value={money(d.my_outstanding ?? 0, ws.set.currency)}
          icon="wallet"
          tone={Number(d.my_outstanding ?? 0) > 0 ? "brand" : "positive"}
          sub={Number(d.my_outstanding ?? 0) > 0 ? "Balance to pay · see how" : "All paid up, thank you"}
          href={owes ? "#pay" : `/s/${setId}/finances/my-dues`}
        />}
        <StatTile
          label={canSeeMoney ? "Set balance" : "Unread messages"}
          value={canSeeMoney ? compactMoney(d.balance ?? 0, ws.set.currency) : num(d.unread_messages ?? 0)}
          icon={canSeeMoney ? "finance" : "chat"}
          tone={canSeeMoney ? "positive" : "info"}
          sub={canSeeMoney ? `${pctLabel(d.collection_rate)} dues collected` : "Across your channels"}
          href={canSeeMoney ? `/s/${setId}/finances` : `/s/${setId}/chat`}
        />
        <StatTile
          label={ws.set.departments_enabled ? "Departments" : "Active projects"}
          value={num(ws.set.departments_enabled ? d.department_count ?? 0 : d.projects?.length ?? 0)}
          icon={ws.set.departments_enabled ? "department" : "project"}
          tone="info"
          sub={ws.set.departments_enabled ? "Closed sub-communities" : "School-wide"}
          href={ws.set.departments_enabled ? `/s/${setId}/departments` : `/s/${setId}/projects`}
        />
      </div>

      {/* Admin pending tasks */}
      {admin && (d.pending_members ?? 0) > 0 ? (
        <Card className="mt-6 border-[var(--color-caution)]/40 bg-[var(--color-caution-soft)]">
          <div className="flex flex-wrap items-center gap-4">
            <Icon name="clock" size={22} className="shrink-0 text-[var(--color-caution-ink)]" />
            <div className="min-w-0 flex-1">
              <p className="font-display text-sm font-semibold text-[var(--color-ink)]">
                {d.pending_members} membership {d.pending_members === 1 ? "request is" : "requests are"} waiting
              </p>
              <p className="mt-0.5 text-sm text-[var(--color-ink-2)]">
                People cannot see the set until an administrator approves them.
              </p>
            </div>
            <Link href={`/s/${setId}/admin/members?status=pending`} className="btn btn-ink btn-sm">
              Review requests
            </Link>
          </div>
        </Card>
      ) : null}

      {/* One column on phones and tablets: a quiz waiting to be played moves up here. */}
      {quizBoard.toPlay ? (
        <div className="mt-6 lg:hidden">
          <QuizLeadersCard setId={setId} meId={ws.membershipId} board={quizBoard} />
        </div>
      ) : null}

      <div className="mt-8 grid gap-6 lg:grid-cols-[1.35fr_1fr]">
        <div className="min-w-0 space-y-6">
          {/* What's next */}
          <section>
            <SectionHeader
              title="What's happening next"
              hint="Events, elections, polls and deadlines in one feed"
              href={`/s/${setId}/calendar`}
              linkLabel="Full calendar"
            />
            {d.calendar?.length ? (
              <ul className="stagger space-y-2">
                {d.calendar.slice(0, 5).map((c) => (
                  <li key={`${c.source_type}-${c.source_id}`}>
                    <Link href={viewerHref(ws, c.href) ?? "#"} className="card card-hover flex items-center gap-4 p-4">
                      <span
                        className="grid h-12 w-12 shrink-0 place-items-center rounded-[var(--radius-md)] text-white"
                        style={{ background: c.color ?? "var(--color-brand)" }}
                      >
                        <Icon name={c.icon ?? "calendar"} size={20} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-display text-[0.95rem] font-semibold">{c.title}</p>
                        <p className="truncate text-sm text-[var(--color-muted)]">
                          {c.subtitle ? `${c.subtitle} · ` : ""}
                          {formatDate(c.starts_at)}{c.all_day ? "" : ` · ${formatTime(c.starts_at)}`}
                        </p>
                      </div>
                      <span className="chip shrink-0">{relativeTime(c.starts_at)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState
                icon="calendar"
                title="Nothing on the calendar yet"
                description="Events, elections, quizzes and dues deadlines will appear here."
                action={
                  can(ws, "events.create") ? (
                    <Link href={`/s/${setId}/events/new`} className="btn btn-primary btn-sm">Create an event</Link>
                  ) : undefined
                }
              />
            )}
          </section>

          {/* Announcements */}
          <section>
            <SectionHeader
              title="Announcements"
              href={`/s/${setId}/community/announcements`}
            />
            {d.announcements?.length ? (
              <ul className="space-y-2">
                {d.announcements.map((a) => (
                  <li key={a.id}>
                    <Link
                      href={`/s/${setId}/community/announcements#${a.id}`}
                      className="card card-hover flex items-start gap-3.5 p-4"
                    >
                      <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[var(--color-brand-soft)] text-[var(--color-brand-dark)]">
                        <IconMegaphone size={17} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-display text-[0.94rem] font-semibold">{a.title}</p>
                          {a.is_pinned ? <Badge icon="pin">Pinned</Badge> : null}
                          {a.priority === "urgent" ? <Badge tone="critical">Urgent</Badge> : null}
                        </div>
                        {a.summary ? (
                          <p className="mt-1 line-clamp-2 text-sm text-[var(--color-muted)]">{a.summary}</p>
                        ) : null}
                        <p className="mt-1.5 text-xs text-[var(--color-subtle)]">
                          {relativeTime(a.publish_at)}
                        </p>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState icon="megaphone" title="No announcements yet" description="Official notices from your executives will show up here." />
            )}
          </section>

          {/* Activity: the latest few here; See all has the full history. */}
          <Card className="max-sm:!hidden">
            <SectionHeader title="Recent activity" href={`/s/${setId}/activity`} />
            {d.activity?.length ? (
              <ul className="space-y-3.5">
                {d.activity.slice(0, 6).map((a, i) => <ActivityItem key={i} a={a} setId={setId} compact />)}
              </ul>
            ) : (
              <p className="py-6 text-center text-sm text-[var(--color-subtle)]">
                Activity from your set will appear here.
              </p>
            )}
          </Card>

          {/* Projects */}
          {d.projects?.length ? (
            <section>
              <SectionHeader title="School projects" hint="Funded across every participating set" href={`/s/${setId}/projects`} />
              <div className="grid gap-3 sm:grid-cols-2">
                {d.projects.map((p) => (
                  <Link key={p.id} href={`/s/${setId}/projects/${p.id}`} className="card card-hover p-5">
                    <div className="flex items-start justify-between gap-3">
                      <p className="font-display text-[0.96rem] font-semibold leading-snug">{p.title}</p>
                      <Badge tone={p.status === "completed" ? "positive" : "info"}>{p.status.replace(/_/g, " ")}</Badge>
                    </div>
                    <p className="tabular mt-3 font-display text-xl font-semibold">
                      {compactMoney(p.raised_amount, p.currency)}
                      <span className="ml-1.5 text-sm font-normal text-[var(--color-subtle)]">
                        of {compactMoney(p.estimated_cost, p.currency)}
                      </span>
                    </p>
                    <div className="mt-3">
                      <Progress value={Number(p.funded_pct)} tone="positive" />
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          ) : null}
        </div>

        {/* ── Right column ─────────────────────────────────────────────── */}
        <div className="min-w-0 space-y-6">
          {departments.length ? (
            <Card>
              <SectionHeader title="Your departments" href={`/s/${setId}/departments`} linkLabel="Browse all" />
              <ul className="space-y-2">
                {departments.map((dep) => (
                  <li key={dep.id}>
                    <Link
                      href={`/s/${setId}/departments/${dep.id}`}
                      className="flex items-center gap-3 rounded-[var(--radius-md)] border border-[var(--color-line)] p-3 transition hover:border-[var(--color-line-strong)] hover:bg-[var(--color-surface-2)]"
                    >
                      <span
                        className="grid h-9 w-9 shrink-0 place-items-center rounded-[var(--radius-sm)] text-white"
                        style={{ background: dep.color ?? "var(--color-brand)" }}
                      >
                        <IconDepartment size={17} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">{dep.name}</p>
                        <p className="text-xs text-[var(--color-subtle)]">{plural(dep.member_count, "member")}</p>
                      </div>
                      {dep.role !== "member" ? <Badge tone="plum">{dep.role}</Badge> : null}
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          ) : ws.set.departments_enabled ? (
            <Card>
              <p className="font-display text-sm font-semibold">Join your department</p>
              <p className="mt-1.5 text-sm leading-relaxed text-[var(--color-muted)]">
                Each department has its own private channels, announcements and dues.
              </p>
              <Link href={`/s/${setId}/departments`} className="btn btn-soft btn-sm mt-4 w-full">
                Browse departments
              </Link>
            </Card>
          ) : null}

          {/* Governance */}
          {(d.active_elections?.length ?? 0) + (d.open_polls?.length ?? 0) > 0 ? (
            <Card>
              <SectionHeader title={toVote ? "Your vote is needed" : "Polls & elections"} hint={toVote ? undefined : ws.visiting ? "Open now for members" : "You've voted in everything that's open"} />
              <ul className="space-y-2.5">
                {d.active_elections?.map((e) => (
                  <li key={e.id} className="rounded-[var(--radius-md)] border border-[var(--color-line)] p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold leading-snug">{e.title}</p>
                      <span className="shrink-0 whitespace-nowrap">
                        <Badge tone={e.has_voted ? "positive" : "caution"}>
                          {e.has_voted ? "Voted" : titleCase(e.stage)}
                        </Badge>
                      </span>
                    </div>
                    {e.voting_closes_at ? (
                      <p className="mt-1 text-xs text-[var(--color-subtle)]">
                        Closes {formatDate(e.voting_closes_at)}
                      </p>
                    ) : null}
                    <Link href={`/s/${setId}/elections/${e.id}`} className="btn btn-soft btn-sm mt-2.5 w-full">
                      {e.has_voted || e.stage !== "voting" ? "View election" : "Cast your vote"}
                    </Link>
                  </li>
                ))}
                {d.open_polls?.map((p) => (
                  <li key={p.id} className="rounded-[var(--radius-md)] border border-[var(--color-line)] p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold leading-snug">{p.question}</p>
                      <span className="shrink-0 whitespace-nowrap">
                        <Badge tone={p.has_voted ? "positive" : "brand"}>
                          {p.has_voted ? "Voted" : `${p.vote_count} ${p.vote_count === 1 ? "vote" : "votes"}`}
                        </Badge>
                      </span>
                    </div>
                    <Link href={`/s/${setId}/community/polls/${p.id}`} className="btn btn-soft btn-sm mt-2.5 w-full">
                      {p.has_voted || ws.visiting ? "See results" : "Vote now"}
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}

          <div className={quizBoard.toPlay ? "max-lg:hidden" : "empty:hidden"}>
            <QuizLeadersCard setId={setId} meId={ws.membershipId} board={quizBoard} />
          </div>

          <CelebrationsCard setId={setId} birthdays={birthdays} dates={setDates} myMembershipId={ws.membershipId} />

          {/* Money snapshot — desktop/tablet only; phones get the stat tile */}
          {canSeeMoney ? (
            <Card className="max-sm:!hidden">
              <SectionHeader title="Money at a glance" href={`/s/${setId}/finances`} />
              <Donut
                size={148}
                thickness={20}
                centerValue={compactMoney(d.balance ?? 0, ws.set.currency)}
                centerLabel="balance"
                data={[
                  { label: "Income", value: Number(d.total_income ?? 0), color: "var(--color-brand)" },
                  { label: "Expenses", value: Number(d.total_expense ?? 0), color: "var(--color-plum)" },
                ]}
              />
              <dl className="mt-5 space-y-2.5 border-t border-[var(--color-line)] pt-4 text-sm">
                <Row label="Outstanding dues" value={money(d.outstanding_total ?? 0, ws.set.currency)} />
                <Row label="Collection rate" value={pctLabel(d.collection_rate)} />
              </dl>
              <Link href={`/s/${setId}/finances/reports`} className="btn btn-ghost btn-sm mt-4 w-full">
                <Icon name="download" size={15} /> Export financials
              </Link>
            </Card>
          ) : null}

          {/* Phones: a short link instead of the full card, to keep Home short. */}
          <Link href={`/s/${setId}/activity`} className="card card-hover flex items-center gap-3.5 p-5 sm:hidden">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[var(--color-positive-soft)] text-[var(--color-positive-ink)]">
              <Icon name="sparkle" size={20} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-display text-sm font-semibold">Recent activity</p>
              <p className="truncate text-xs text-[var(--color-muted)]">
                {d.activity?.[0] ? `${d.activity[0].actor ?? "Someone"} ${d.activity[0].verb}${d.activity[0].object_label ? ` ${d.activity[0].object_label}` : ""}` : "Who joined and what's new"}
              </p>
            </div>
            <IconArrow size={17} className="shrink-0 text-[var(--color-subtle)]" />
          </Link>

          <Link href={`/s/${setId}/resources`} className="card card-hover flex items-center gap-3.5 p-5">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[var(--color-plum-soft)] text-[var(--color-plum)]">
              <Icon name="resources" size={20} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-display text-sm font-semibold">Albums & resources</p>
              <p className="text-xs text-[var(--color-muted)]">Photos, documents and useful links</p>
            </div>
            <IconArrow size={17} className="shrink-0 text-[var(--color-subtle)]" />
          </Link>
        </div>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-[var(--color-muted)]">{label}</dt>
      <dd className="tabular font-semibold">{value}</dd>
    </div>
  );
}

function pctLabel(v: number | undefined) {
  return `${Number(v ?? 0).toFixed(0)}%`;
}
