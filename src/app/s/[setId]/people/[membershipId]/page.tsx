import { ContactLinks } from "@/components/business/contact-links";
import { ExpandableText } from "@/components/expandable-text";
import { safeHref } from "@/lib/validate";
import { CoverLayer } from "@/components/cover/cover-layer";
import Link from "next/link";
import { after } from "next/server";
import { encodeFilters } from "@/lib/member-filters";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { can, getWorkspace } from "@/lib/workspace";
import { Avatar, Badge, Card, EmptyState, SectionHeader, AffiliationChip } from "@/components/ui";
import { IconBriefcase, IconLink, IconPin, IconTrophy, IconWhatsapp } from "@/components/icons";
import { first } from "@/lib/rows";
import { formatDate, relativeTime, titleCase } from "@/lib/format";
import { CardStudio } from "@/components/celebrations/card-studio";
import { ReportMemberButton } from "@/components/moderation/report-member-button";
import { CardWall } from "@/components/celebrations/card-wall";
import type { BirthdayRow } from "@/components/dashboard/celebrations-card";
import { orderedSections, type Featured, type ProfileLayout, type SectionKey } from "@/lib/profile-page";
import type { ReactNode } from "react";

export const metadata = { title: "Member profile" };

export default async function MemberProfilePage({
  params,
}: {
  params: Promise<{ setId: string; membershipId: string }>;
}) {
  const { setId, membershipId } = await params;
  const ws = await getWorkspace(setId);
  const supabase = await createClient();

  const { data: m } = await supabase
    .from("set_memberships")
    .select(
      `id, user_id, nickname, school_name_used, student_id_visible, course, class_arm, admission_year,
       graduation_year, was_prefect, prefect_position, prefect_year, hostel_room, clubs, fun_fact,
       joined_at, is_founder, verification, status, card_wall, pinned_card_id, profile_layout, featured,
       profiles!set_memberships_user_id_fkey ( id, display_name, avatar_url, bio, profession, employer, employment, city, state,
                  country, linkedin_url, x_url, instagram_url, website_url, cover_style, cover_url, cover_position ),
       set_departments ( id, name, color ),
       institution_houses ( id, name, color ),
       institution_hostels ( id, name )`,
    )
    .eq("id", membershipId)
    .eq("set_id", setId)
    .maybeSingle();

  if (!m) notFound();
  // Count the visit (privately, for "Your people" on the People page) without slowing the page.
  if (m.id !== ws.membershipId && !ws.visiting) {
    after(async () => {
      await supabase.rpc("record_profile_view", { p_membership: m.id }).then(() => undefined, () => undefined);
    });
  }

  const p = first(m.profiles) as {
    id: string; display_name: string | null; avatar_url: string | null; bio: string | null;
    profession: string | null; employer: string | null; employment: string | null;
    city: string | null; state: string | null; country: string | null;
    linkedin_url: string | null; x_url: string | null; instagram_url: string | null;
    website_url: string | null; cover_style: string | null; cover_url: string | null; cover_position: unknown;
  } | null;

  const dept = first(m.set_departments) as { id: string; name: string; color: string | null } | null;
  const house = first(m.institution_houses) as { name: string; color: string | null } | null;
  const hostel = first(m.institution_hostels) as { name: string } | null;

  const [{ data: businesses }, { data: roles }, { data: groups }, { data: bdays }, { data: cards }, { data: wa }, { data: visData }] = await Promise.all([
    supabase
      .from("businesses")
      .select("id, name, category, description, logo_url, website, whatsapp, instagram, linkedin, email, offerings")
      .eq("owner_id", m.user_id)
      .eq("is_published", true),
    supabase
      .from("member_roles")
      .select("id, set_roles ( name, color, department_id )")
      .eq("membership_id", membershipId)
      .eq("status", "accepted"),
    supabase
      .from("group_members")
      .select("role, groups ( id, name )")
      .eq("membership_id", membershipId)
      .eq("status", "active"),
    supabase.rpc("set_birthdays", { p_set: setId, p_days: 366 }),
    supabase
      .from("greeting_cards")
      .select("id, occasion, design, message, created_at, sender_membership_id, set_memberships!greeting_cards_sender_membership_id_fkey ( id, profiles!set_memberships_user_id_fkey ( display_name ) )")
      .eq("recipient_membership_id", membershipId)
      .order("created_at", { ascending: false })
      .limit(60),
    supabase.rpc("member_whatsapp", { p_membership: membershipId }),
    // Which details this viewer may see, from the member's privacy settings.
    supabase.rpc("profile_visibility", { p_membership: membershipId }),
  ]);
  const vis = (visData ?? {}) as Partial<Record<"employment" | "location" | "house" | "hostel" | "business", boolean>>;
  const sees = (k: keyof typeof vis) => vis[k] !== false;
  const whatsappDigits = typeof wa === "string" && wa.length >= 8 ? wa : null;

  // Birthday status: today, or later this calendar month with a countdown.
  const bday = ((bdays ?? []) as BirthdayRow[]).find((b) => b.membership_id === membershipId) ?? null;
  const thisMonth = new Date(new Date().toLocaleString("en-US", { timeZone: "Africa/Lagos" })).getMonth() + 1;
  const birthdayStatus = bday
    ? bday.is_today
      ? "Birthday today"
      : bday.birth_month === thisMonth && bday.days_until <= 31
        ? `Birthday in ${bday.days_until} day${bday.days_until === 1 ? "" : "s"}`
        : null
    : null;

  const wall = ((cards ?? []) as Array<Record<string, unknown>>).map((c) => {
    const sm = first(c.set_memberships as unknown as { id: string; profiles: unknown }) as { id: string; profiles: unknown } | null;
    const pr = first(sm?.profiles as { display_name: string | null }) as { display_name: string | null } | null;
    return {
      id: c.id as string,
      occasion: c.occasion as string,
      design: c.design as string,
      message: c.message as string,
      created_at: c.created_at as string,
      // No sender row means SetHub sent it: a SetHub admin has no profile in the set.
      from: sm ? pr?.display_name ?? "A classmate" : "SetHub",
      fromId: sm?.id ?? null,
      mine: c.sender_membership_id === ws.membershipId,
    };
  });
  // Emoji reactions on the visible cards.
  const { data: reactionRows } = wall.length
    ? await supabase.from("card_reactions").select("card_id, emoji, membership_id").in("card_id", wall.map((c) => c.id))
    : { data: [] as Array<{ card_id: string; emoji: string; membership_id: string }> };
  const reactionsFor = (cardId: string) => {
    const by = new Map<string, { emoji: string; count: number; mine: boolean }>();
    for (const r of (reactionRows ?? []) as Array<{ card_id: string; emoji: string; membership_id: string }>) {
      if (r.card_id !== cardId) continue;
      const cur = by.get(r.emoji) ?? { emoji: r.emoji, count: 0, mine: false };
      cur.count += 1;
      if (r.membership_id === ws.membershipId) cur.mine = true;
      by.set(r.emoji, cur);
    }
    return [...by.values()];
  };
  const thisYear = new Date().getFullYear();
  const birthdaySigners = new Set(wall.filter((c) => c.occasion === "birthday" && new Date(c.created_at).getFullYear() === thisYear).map((c) => c.fromId ?? c.id)).size;

  const isSelf = m.user_id === ws.userId;
  const setLabel = `${ws.set.institution.short_name ?? ws.set.institution.name} ${ws.set.name}`;
  const cardsPrivate = m.card_wall === "me";
  const sections = orderedSections((m.profile_layout ?? {}) as ProfileLayout);
  const hiddenSections = sections.filter((x) => x.hidden);

  // Featured: one business or project under the header.
  const featured = (m.featured ?? null) as Featured | null;
  let featuredBlock: ReactNode = null;
  if (featured?.kind === "business" && sees("business")) {
    const b = (businesses ?? []).find((x) => x.id === featured.id);
    if (b) {
      featuredBlock = (
        <Card className="mt-6">
          <p className="t-eyebrow mb-2">Featured</p>
          <div className="flex items-start gap-3.5">
            <Avatar name={b.name} src={b.logo_url} size={48} />
            <div className="min-w-0 flex-1">
              <p className="font-display text-[1.05rem] font-semibold">{b.name}</p>
              {b.category ? <p className="text-sm text-[var(--color-muted)]">{b.category}</p> : null}
              {b.description ? <p className="mt-1.5 line-clamp-3 text-sm leading-relaxed text-[var(--color-ink-2)]">{b.description}</p> : null}
              <ContactLinks business={b} className="mt-3" />
            </div>
          </div>
        </Card>
      );
    }
  } else if (featured?.kind === "project") {
    const { data: pr } = await supabase
      .from("projects")
      .select("id, title, summary")
      .eq("id", featured.id)
      .eq("institution_id", ws.set.institution.id)
      .maybeSingle();
    if (pr) {
      featuredBlock = (
        <Link href={`/s/${setId}/projects/${pr.id}`} className="card card-hover mt-6 block p-5">
          <p className="t-eyebrow mb-1.5">Featured project</p>
          <p className="font-display text-[1.05rem] font-semibold">{pr.title}</p>
          {pr.summary ? <p className="mt-1 line-clamp-2 text-sm text-[var(--color-muted)]">{pr.summary}</p> : null}
        </Link>
      );
    }
  }
  // The RPC only returns IDs this viewer may see (own, shared, or admin).
  const { data: sid } = await supabase.rpc("member_student_ids", { p_set: setId });
  const studentId =
    ((sid ?? []) as Array<{ membership_id: string; student_id: string }>).find((r) => r.membership_id === m.id)?.student_id ?? null;
  const studentIdNote = m.student_id_visible ? "Visible to members" : "Visible to administrators";


  // Each section the member can reorder or hide. Empty ones are skipped.
  const sectionFor: Record<SectionKey, ReactNode> = {
    // No cards yet: leave the section out instead of showing an empty box.
    cards: wall.length === 0 || (cardsPrivate && !isSelf) ? null : (
      <CardWall
        title={bday?.is_today ? `${(p?.display_name ?? "Their").split(" ")[0]}'s birthday cards` : "Cards & wishes"}
        hint={
          bday?.is_today
            ? birthdaySigners ? `${birthdaySigners} classmate${birthdaySigners === 1 ? " has" : "s have"} sent one so far` : undefined
            : wall.length
              ? `${wall.length} card${wall.length === 1 ? "" : "s"} from classmates`
              : undefined
        }
        note={isSelf && cardsPrivate ? "Only you can see these cards. Change this in your profile settings." : undefined}
        cards={[...wall]
          .sort((a, b) => Number(b.id === m.pinned_card_id) - Number(a.id === m.pinned_card_id))
          .map((c) => ({
            id: c.id,
            occasion: c.occasion,
            design: c.design,
            message: c.message,
            from: c.from,
            fromHref: c.fromId ? `/s/${setId}/people/${c.fromId}` : null,
            when: relativeTime(c.created_at),
            canRemove: c.mine || isSelf,
            mine: c.mine,
            pinned: c.id === m.pinned_card_id,
            reactions: reactionsFor(c.id),
            // Sealed until opened, unless they've already reacted to it.
            fresh: isSelf && Date.now() - Date.parse(c.created_at) < 14 * 86_400_000 && !reactionsFor(c.id).some((r) => r.mine),
          }))}
        to={(p?.display_name ?? "Classmate").split(" ")[0]}
        year={ws.set.graduation_year}
        setLabel={setLabel}
        reactable={{ setId, membershipId: ws.visiting ? null : ws.membershipId }}
        empty={isSelf ? "Cards your classmates send you will appear here." : ws.visiting ? "No cards yet." : "No cards yet. Yours could be the first."}
        storageKey={`sh-cardwall-${membershipId}`}
        startOpen
        className=""
      />
    ),
    school: (
          <Card>
            <SectionHeader title={`At ${ws.set.institution.short_name ?? ws.set.institution.name}`} />
            <dl className="grid gap-x-6 gap-y-3.5 sm:grid-cols-2">
              <Detail label="Set" value={ws.set.name} />
              <Detail label="Graduated" value={m.graduation_year ? String(m.graduation_year) : "—"} />
              {m.admission_year ? <Detail label="Admitted" value={String(m.admission_year)} /> : null}
              {m.course ? <Detail label="Course" value={m.course} /> : null}
              {m.class_arm ? <Detail label="Class" value={m.class_arm} /> : null}
              {dept ? <Detail label="Department" value={dept.name} /> : null}
              {house && sees("house") ? <Detail label="House" value={house.name} /> : null}
              {hostel && sees("hostel") ? (
                <Detail label="Hostel" value={`${hostel.name}${m.hostel_room ? ` · ${m.hostel_room}` : ""}`} />
              ) : null}
              {m.school_name_used ? <Detail label="Known in school as" value={m.school_name_used} /> : null}
              {studentId ? (
                <Detail label="Student ID" value={studentId} note={studentIdNote} />
              ) : null}
              <Detail label="Joined SetHub" value={formatDate(m.joined_at)} />
            </dl>
            {m.clubs?.length ? (
              <div className="mt-5 border-t border-[var(--color-line)] pt-4">
                <p className="field-label">Clubs & societies</p>
                <div className="flex flex-wrap gap-1.5">
                  {m.clubs.map((c: string) => <Badge key={c}>{c}</Badge>)}
                </div>
              </div>
            ) : null}
            {m.fun_fact ? (
              <div className="mt-5 rounded-[var(--radius-md)] bg-[var(--color-brand-soft)] p-4">
                <p className="text-xs font-semibold uppercase tracking-[0.1em] text-[var(--color-brand-dark)]">
                  One thing about them
                </p>
                <ExpandableText text={m.fun_fact} className="mt-1.5 text-sm text-[var(--color-brand-deep)]" />
              </div>
            ) : null}
          </Card>
    ),
    today:
      (sees("employment") && (p?.employment || p?.profession || p?.employer)) ||
      (sees("location") && (p?.city || p?.state)) ||
      p?.linkedin_url || p?.x_url || p?.instagram_url || p?.website_url ? (
          <Card>
            <SectionHeader title="Today" />
            <dl className="space-y-3.5">
              {sees("employment") && p?.employment ? <Detail label="Status" value={titleCase(p.employment)} /> : null}
              {sees("employment") && p?.profession ? <Detail label="Profession" value={p.profession} /> : null}
              {sees("employment") && p?.employer ? <Detail label="Organisation" value={p.employer} /> : null}
              {sees("location") && (p?.city || p?.state) ? (
                <Detail label="Based in" value={[p?.city, p?.state, p?.country].filter(Boolean).join(", ")} />
              ) : null}
            </dl>
            {(p?.linkedin_url || p?.x_url || p?.instagram_url || p?.website_url) ? (
              <div className="mt-5 flex flex-wrap gap-2 border-t border-[var(--color-line)] pt-4">
                {[
                  ["LinkedIn", p?.linkedin_url],
                  ["X", p?.x_url],
                  ["Instagram", p?.instagram_url],
                  ["Website", p?.website_url],
                ].map(([label, url]) =>
                  url ? (
                    <a key={label} href={safeHref(url)} target="_blank" rel="noopener noreferrer" className="chip hover:border-[var(--color-ink)]">
                      <IconLink size={13} /> {label}
                    </a>
                  ) : null,
                )}
              </div>
            ) : null}
          </Card>
      ) : null,
    business: sees("business") && businesses?.length ? (
      <>
          {businesses?.length ? (
            <Card>
              <SectionHeader title="Their business" hint="Support an alumnus" />
              <ul className="space-y-3">
                {businesses.map((b) => (
                  <li key={b.id} className="rounded-[var(--radius-md)] border border-[var(--color-line)] p-4">
                    <div className="flex items-start gap-3.5">
                      <Avatar name={b.name} src={b.logo_url} size={44} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-display text-[0.96rem] font-semibold">{b.name}</p>
                        {b.category ? <p className="text-sm text-[var(--color-muted)]">{b.category}</p> : null}
                        {b.description ? (
                          <p className="mt-1.5 line-clamp-3 text-sm leading-relaxed text-[var(--color-ink-2)]">
                            {b.description}
                          </p>
                        ) : null}
                        {b.offerings?.length ? (
                          <div className="mt-3 flex flex-wrap gap-1.5" aria-label="Products and services">
                            {(b.offerings as string[]).map((o) => <Badge key={o}>{o}</Badge>)}
                          </div>
                        ) : null}
                        <ContactLinks business={b} className="mt-3" />
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}
      </>
    ) : null,
    committees: groups?.length ? (
      <>
          {groups?.length ? (
            <Card>
              <SectionHeader title="Committees" />
              <ul className="space-y-2">
                {groups.map((g, i) => {
                  const grp = first(g.groups) as { id: string; name: string } | null;
                  if (!grp) return null;
                  return (
                    <li key={i}>
                      <Link
                        href={`/s/${setId}/community/groups/${grp.id}`}
                        className="flex items-center justify-between gap-3 rounded-[var(--radius-sm)] border border-[var(--color-line)] px-3.5 py-2.5 text-sm transition hover:border-[var(--color-line-strong)]"
                      >
                        <span className="truncate font-medium">{grp.name}</span>
                        <Badge>{titleCase(g.role)}</Badge>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </Card>
          ) : null}
      </>
    ) : null,
  };

  const hasStatus =
    m.was_prefect || m.is_founder || m.verification === "verified" ||
    (roles ?? []).some((r) => {
      const role = first(r.set_roles) as { name: string } | null;
      return role && role.name !== "Member" && role.name !== "Department Member";
    });

  return (
    <div className="mx-auto max-w-[76rem]">
      <Link href={`/s/${setId}/people`} className="btn btn-quiet btn-sm mb-4">← Back to people</Link>

      <div className="card overflow-hidden p-0">
        <div className="relative h-32 overflow-hidden sm:h-40">
          <CoverLayer style={p?.cover_style ?? (p?.cover_url ? "photo" : "brand")} url={p?.cover_url} position={p?.cover_position} />
        </div>
        <div className="relative px-6 pb-6 sm:px-8">
          <div className="-mt-10">
            <div className="inline-flex rounded-full bg-[var(--color-surface)] p-1 shadow-sm">
              <Avatar name={p?.display_name} src={p?.avatar_url} size={80} />
            </div>
          </div>

          <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <h1 className="t-h2 leading-tight">{p?.display_name ?? "Member"}</h1>
              {birthdayStatus ? (
                <span className={`mt-2 inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ${bday?.is_today ? "bg-[var(--color-brand-panel)] text-white" : "bg-[var(--color-caution-soft)] text-[var(--color-ink-2)]"}`}>
                  {birthdayStatus}
                </span>
              ) : null}
              <p className="mt-1 text-[var(--color-muted)]">
                {m.nickname ? `“${m.nickname}” · ` : ""}
                {(sees("employment") ? p?.profession : null) ?? m.course ?? "Member of this set"}
              </p>
            </div>
            {isSelf ? (
              <div className="flex shrink-0 flex-wrap gap-2">
                {!whatsappDigits ? (
                  <Link href="/account" className="btn btn-quiet btn-sm"><IconWhatsapp size={14} /> Add WhatsApp</Link>
                ) : null}
                <Link href={`/s/${setId}/settings/profile`} className="btn btn-ghost btn-sm">Edit my set profile</Link>
              </div>
            ) : (
              <div className="flex shrink-0 flex-wrap gap-2">
                {whatsappDigits ? (
                  <a
                    href={`https://wa.me/${whatsappDigits}?text=${encodeURIComponent(`Hi ${(p?.display_name ?? "").split(" ")[0]}, it's ${ws.profile.first_name ?? ws.profile.display_name ?? "a classmate"} from ${ws.set.institution.short_name ?? ws.set.institution.name} ${ws.set.name} on SetHub 👋`)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-sm bg-[#25D366] text-[#073b26] hover:bg-[#1ebe5b]"
                  >
                    <IconWhatsapp size={15} /> Message
                  </a>
                ) : null}
                {!ws.visiting ? <CardStudio
                  setId={setId}
                  recipientMembershipId={membershipId}
                  myMembershipId={ws.membershipId}
                  recipientName={p?.display_name ?? "your classmate"}
                  myName={ws.profile.display_name ?? "A classmate"}
                  setLabel={setLabel}
                  year={ws.set.graduation_year}
                  defaultOccasion={bday && bday.days_until <= 7 ? "birthday" : "congratulations"}
                  buttonLabel={bday?.is_today ? "Send a birthday card" : "Send a card"}
                /> : null}
              </div>
            )}
          </div>

          {dept || (house && sees("house")) || (hostel && sees("hostel")) ? (
            <div className="mt-5 flex flex-wrap gap-1.5" aria-label="In school">
              {house && sees("house") ? <AffiliationChip kind="house" name={house.name} color={house.color} /> : null}
              {hostel && sees("hostel") ? <AffiliationChip kind="hostel" name={hostel.name} detail={m.hostel_room} /> : null}
              {dept ? <AffiliationChip kind="department" name={dept.name} /> : null}
            </div>
          ) : null}

          {hasStatus ? (
          <div className="mt-6">
            <p className="t-eyebrow mb-2">Status</p>
            <div className="flex flex-wrap gap-1.5">
              {m.was_prefect ? (
                <Badge tone="caution" icon="trophy">
                  {m.prefect_position ?? "Prefect"}{m.prefect_year ? ` · ${m.prefect_year}` : ""}
                </Badge>
              ) : null}
              {m.is_founder ? <Badge tone="brand">Founding member</Badge> : null}
              {m.verification === "verified" ? <Badge tone="positive" icon="check">Verified</Badge> : null}
              {(roles ?? []).map((r) => {
                const role = first(r.set_roles) as { name: string; color: string | null; department_id: string | null } | null;
                if (!role || role.name === "Member" || role.name === "Department Member") return null;
                return <Badge key={r.id} tone="brand" icon="shield">{role.name}</Badge>;
              })}
            </div>
          </div>
          ) : null}

          {p?.bio ? (
            <ExpandableText text={p.bio} className="mt-5 max-w-2xl text-[var(--color-ink-2)]" />
          ) : null}
        </div>
      </div>

      {featuredBlock}

      <div className="mt-6 grid items-start gap-5 lg:grid-cols-2">
        {sections
          .filter((x) => !x.hidden && sectionFor[x.key])
          .map((x) => (
            <div key={x.key} className={x.key === "cards" ? "lg:col-span-2" : ""}>{sectionFor[x.key]}</div>
          ))}
          {!isSelf ? (
            <Card>
              <p className="font-display text-sm font-semibold">Find more like them</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {dept ? (
                  <Link href={`/s/${setId}/people?f=${encodeURIComponent(encodeFilters([{ col: "department", op: "is", value: dept.name }]))}`} className="chip hover:border-[var(--color-ink)]">
                    <IconPin size={13} /> Same department
                  </Link>
                ) : null}
                {m.was_prefect ? (
                  <Link href={`/s/${setId}/people?f=${encodeURIComponent(encodeFilters([{ col: "prefect", op: "is", value: "Yes" }]))}`} className="chip hover:border-[var(--color-ink)]">
                    <IconTrophy size={13} /> Former prefects
                  </Link>
                ) : null}
                <Link href={`/s/${setId}/people/businesses`} className="chip hover:border-[var(--color-ink)]">
                  <IconBriefcase size={13} /> Alumni businesses
                </Link>
              </div>
            </Card>
          ) : null}
      </div>

      {isSelf && hiddenSections.length ? (
        <p className="mt-4 text-xs text-[var(--color-subtle)]">
          Hidden on your profile: {hiddenSections.map((x) => x.label).join(", ")}.{" "}
          <Link href={`/s/${setId}/settings/profile`} className="font-semibold text-[var(--color-brand-dark)] hover:underline">Change</Link>
        </p>
      ) : null}

      {m.status !== "active" ? (
        <div className="mt-6">
          <EmptyState
            icon="lock"
            title="This membership is not active"
            description={can(ws, "members.approve") ? "An administrator has to approve or restore it before this person appears in the directory." : "This person isn't an active member of the set right now."}
          />
        </div>
      ) : null}
      {!isSelf && !ws.visiting ? (
        <div className="mt-6 flex justify-center">
          <ReportMemberButton setId={setId} membershipId={membershipId} name={p?.display_name ?? "this member"} runsSet={m.user_id === ws.set.owner_id} />
        </div>
      ) : null}
    </div>
  );
}

function Detail({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div>
      <dt className="text-[0.72rem] font-semibold uppercase tracking-[0.1em] text-[var(--color-subtle)]">{label}</dt>
      <dd className="mt-0.5 text-sm font-medium text-[var(--color-ink)]">
        {value}
        {note ? <span className="block text-[0.68rem] font-normal text-[var(--color-subtle)]">{note}</span> : null}
      </dd>
    </div>
  );
}
