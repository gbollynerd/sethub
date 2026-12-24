import { plural } from "@/lib/format";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getCommunities, getUser } from "@/lib/workspace";
import { Logo } from "@/components/brand";
import { Avatar, Badge } from "@/components/ui";
import { IconDepartment, IconPeople, IconSchool } from "@/components/icons";
import { RedeemInvite } from "@/components/invite/redeem-invite";
import type { JoinOptions } from "@/components/onboarding/join-details";

import type { Metadata } from "next";
import { getInvitePreview } from "./preview";

/** Link previews (WhatsApp, iMessage) show the set's name and school; the image comes from opengraph-image. */
export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const { token } = await params;
  const invite = await getInvitePreview(token);
  if (!invite || !invite.is_valid) return { title: "You have been invited" };
  const title = `Join ${invite.set_name} on SetHub`;
  const description = `${invite.institution_name} · Class of ${invite.graduation_year}. Your set, all in one place.`;
  return { title, description, openGraph: { title, description }, twitter: { card: "summary_large_image", title, description } };
}

interface Preview {
  invite_id: string;
  scope: string;
  set_id: string;
  set_name: string;
  institution_name: string;
  institution_logo: string | null;
  graduation_year: number;
  department_id: string | null;
  department_name: string | null;
  member_count: number;
  is_valid: boolean;
  reason: string | null;
}

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const supabase = await createClient();
  const user = await getUser();

  const { data } = await supabase.rpc("preview_invite", { p_token: token });
  const invite = (Array.isArray(data) ? data[0] : data) as Preview | undefined;

  // Already in this set? Then there is nothing to fill in.
  const membership = user && invite ? (await getCommunities()).find((c) => c.set_id === invite.set_id) : undefined;
  let inDepartment = false;
  if (membership?.status === "active" && invite?.department_id) {
    const { count } = await supabase
      .from("department_memberships")
      .select("id", { count: "exact", head: true })
      .eq("membership_id", membership.membership_id)
      .eq("department_id", invite.department_id);
    inDepartment = (count ?? 0) > 0;
  }
  // Departments a new member picks from, so their department matches the admin's list.
  // Department, house and hostel lists, so new members' details match the admin's lists.
  const { data: optionsData } =
    user && invite && invite.is_valid && !membership
      ? await supabase.rpc("join_options", { p_token: token })
      : { data: null };
  const joinOptions = (optionsData ?? null) as JoinOptions | null;
  // A department invite already decides the department.
  const options = joinOptions && invite?.scope === "department" ? { ...joinOptions, departments: [], department_required: false } : joinOptions;

  return (
    <div className="min-h-dvh">
      <header className="border-b border-[var(--color-line)]">
        <div className="mx-auto flex max-w-[44rem] items-center justify-between px-5 py-4 sm:px-8">
          <Logo href="/" />
          {!user ? <Link href="/login" className="btn btn-quiet btn-sm">Sign in</Link> : null}
        </div>
      </header>

      <main className="mx-auto max-w-[44rem] px-5 py-14 sm:px-8">
        {!invite ? (
          <div className="card animate-rise p-10 text-center">
            <h1 className="t-h2">This invite link is not valid</h1>
            <p className="t-lead mx-auto mt-3 max-w-sm">
              It may have been mistyped or revoked. Ask whoever shared it to send you a fresh link.
            </p>
            <Link href="/onboarding/join" className="btn btn-primary mt-7">Find my set instead</Link>
          </div>
        ) : (
          <div className="card animate-rise overflow-hidden p-0">
            <div className="relative overflow-hidden bg-[var(--color-brand-panel)] px-8 py-10 text-center text-white">
              <div className="relative">
                <Avatar
                  name={invite.institution_name}
                  src={invite.institution_logo}
                  size={64}
                  ring
                />
                <p className="mt-5 text-xs font-semibold uppercase tracking-[0.14em] text-white/65">
                  You have been invited to join
                </p>
                <h1 className="mt-2 font-display text-[1.9rem] font-semibold leading-tight tracking-tight">
                  {invite.institution_name}
                </h1>
                <p className="mt-1 text-white/80">{invite.set_name}</p>

                {invite.department_name ? (
                  <span className="chip mt-4 border-white/25 bg-white/15 text-white">
                    <IconDepartment size={14} /> {invite.department_name} department
                  </span>
                ) : null}
              </div>
            </div>

            <div className="p-7 sm:p-8">
              <div className="mb-6 flex flex-wrap gap-2">
                <Badge icon="people">{plural(invite.member_count, "member")}</Badge>
                <Badge icon="school">Class of {invite.graduation_year}</Badge>
                {invite.scope === "department" ? (
                  <Badge tone="plum" icon="department">Department invite</Badge>
                ) : null}
              </div>

              {!invite.is_valid ? (
                <div className="rounded-[var(--radius-sm)] bg-[var(--color-critical-soft)] px-4 py-3.5 text-sm text-[var(--color-critical-ink)]">
                  {invite.reason ?? "This invite is no longer usable."}
                </div>
              ) : membership?.status === "active" && (!invite.department_id || inDepartment) ? (
                <div>
                  <p className="text-sm leading-relaxed text-[var(--color-muted)]">
                    {invite.department_id
                      ? `You're already in ${invite.department_name ?? "this department"}.`
                      : `You're already a member of ${invite.set_name}.`}
                  </p>
                  <Link
                    href={invite.department_id ? `/s/${invite.set_id}/departments/${invite.department_id}` : `/s/${invite.set_id}`}
                    className="btn btn-primary mt-6 w-full"
                  >
                    Go to {invite.department_id ? invite.department_name ?? "the department" : invite.set_name}
                  </Link>
                </div>
              ) : membership?.status === "pending" ? (
                <div>
                  <p className="text-sm leading-relaxed text-[var(--color-muted)]">
                    You've already asked to join. An administrator will review your request.
                  </p>
                  <Link href={`/app/pending/${invite.set_id}`} className="btn btn-ghost mt-6 w-full">See your request</Link>
                </div>
              ) : membership?.status === "suspended" ? (
                <div className="rounded-[var(--radius-sm)] bg-[var(--color-critical-soft)] px-4 py-3.5 text-sm text-[var(--color-critical-ink)]">
                  Your membership in this set is suspended. Please contact the set administrators.
                </div>
              ) : user ? (
                <RedeemInvite
                  token={token}
                  departmentName={invite.department_name}
                  existingMember={membership?.status === "active"}
                  options={options}
                />
              ) : (
                <div>
                  <p className="text-sm leading-relaxed text-[var(--color-muted)]">
                    Create a SetHub account or sign in to join this community. One account covers
                    every set you belong to.
                  </p>
                  <div className="mt-6 flex flex-col gap-3 sm:flex-row">
                    <Link
                      href={`/signup?invite=${encodeURIComponent(token)}`}
                      className="btn btn-primary flex-1"
                    >
                      Create account & join
                    </Link>
                    <Link
                      href={`/login?next=${encodeURIComponent(`/invite/${token}`)}`}
                      className="btn btn-ghost flex-1"
                    >
                      I already have an account
                    </Link>
                  </div>
                </div>
              )}

              <div className="mt-8 grid gap-3 border-t border-[var(--color-line)] pt-6 sm:grid-cols-3">
                {[
                  { i: IconSchool, t: "Private to this set", d: "Nothing you post here reaches your other communities." },
                  { i: IconPeople, t: "Find your people", d: "Search by house, hostel, department or profession." },
                  { i: IconDepartment, t: "Open books", d: "Dues, expenses and project spending in plain view." },
                ].map((f) => (
                  <div key={f.t}>
                    <f.i size={18} className="text-[var(--color-brand-dark)]" />
                    <p className="mt-2 text-sm font-semibold">{f.t}</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-[var(--color-muted)]">{f.d}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

// Personalised to the signed-in user — never prerender at build time.
export const dynamic = "force-dynamic";
