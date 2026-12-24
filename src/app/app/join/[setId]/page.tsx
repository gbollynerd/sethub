import Link from "next/link";
import { resolveSetLogo } from "@/lib/set-logo";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCommunities } from "@/lib/workspace";
import { safeNext } from "@/lib/safe-redirect";
import { Logo, LogoMark } from "@/components/brand";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { Avatar } from "@/components/ui";
import { JoinSetButton } from "@/components/onboarding/join-set-button";
import type { JoinOptions } from "@/components/onboarding/join-details";

export const metadata = { title: "Join this set" };
export const dynamic = "force-dynamic";

/**
 * Where a signed-in person lands when they open a link to a set they are not
 * in yet, such as a poll shared on WhatsApp. They can join here and go
 * straight to the link.
 */
export default async function JoinSetPage({
  params,
  searchParams,
}: {
  params: Promise<{ setId: string }>;
  searchParams: Promise<{ next?: string }>;
}) {
  const { setId } = await params;
  const sp = await searchParams;
  const next = safeNext(sp.next, `/s/${setId}`);
  const target = next.startsWith(`/s/${setId}`) ? next : `/s/${setId}`;

  const communities = await getCommunities();
  const membership = communities.find((c) => c.set_id === setId);
  if (membership?.status === "active") redirect(target);
  if (membership?.status === "pending") redirect(`/app/pending/${setId}`);

  const supabase = await createClient();
  const { data: set } = await supabase
    .from("sets")
    .select("name, member_count, join_policy, department_required, logo_url, logo_choice, institution:institutions(name, short_name, logo_url)")
    .eq("id", setId)
    .maybeSingle();

  const { data: optionsData } = set ? await supabase.rpc("join_options", { p_set: setId }) : { data: null };
  const options = (optionsData ?? null) as JoinOptions | null;

  const institution = (set?.institution ?? null) as
    | { name: string; short_name: string | null; logo_url: string | null }
    | null;
  const suspended = membership?.status === "suspended";
  const canJoinHere = !!set && !suspended && set.join_policy !== "closed" && set.join_policy !== "invite_only";

  return (
    <div className="min-h-dvh">
      <header className="border-b border-[var(--color-line)]">
        <div className="mx-auto flex max-w-[46rem] items-center justify-between px-5 py-4 sm:px-8">
          <Link href="/app" aria-label="SetHub home" className="min-[375px]:hidden"><LogoMark size={28} /></Link>
          <span className="hidden min-[375px]:block"><Logo href="/app" /></span>
          <div className="flex items-center gap-1">
            <Link href="/app?switch=1" className="btn btn-quiet btn-sm shrink-0 whitespace-nowrap max-sm:px-3 max-[374px]:px-2">My communities</Link>
            <SignOutButton />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[46rem] px-5 py-16 sm:px-8">
        <div className="card animate-rise p-8 text-center sm:p-12">
          {!set ? (
            <>
              <h1 className="t-h2">This link isn't available</h1>
              <p className="t-lead mx-auto mt-3 max-w-md">
                The set may have been removed, or it isn't listed in the directory. Ask the person who shared it for an invite link.
              </p>
            </>
          ) : (
            <>
              <h1 className="t-h2">This link is for a set you haven't joined</h1>
              <p className="t-lead mx-auto mt-3 max-w-md">
                {suspended
                  ? "Your membership in this set is suspended. Please contact the set administrators."
                  : !canJoinHere
                    ? "This set only takes new members through an invite link. Ask an administrator for one."
                    : set.join_policy === "open"
                      ? "Join the set to see it."
                      : "Ask to join the set. You'll see it once an administrator approves you."}
              </p>

              <div className="mx-auto mt-8 flex max-w-sm items-center gap-4 rounded-[var(--radius-lg)] bg-[var(--color-surface-2)] p-4 text-left">
                <Avatar name={institution?.short_name ?? institution?.name ?? "Set"} src={resolveSetLogo(set?.logo_choice as string | null, set?.logo_url as string | null, institution?.logo_url)} size={46} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-display text-sm font-semibold">{institution?.name}</p>
                  <p className="truncate text-xs text-[var(--color-muted)]">
                    {set.name} · {set.member_count} {set.member_count === 1 ? "member" : "members"}
                  </p>
                </div>
              </div>

              {canJoinHere ? (
                <JoinSetButton
                  setId={setId}
                  open={set.join_policy === "open"}
                  next={target}
                  options={options}
                />
              ) : null}
              {canJoinHere ? (
                <p className="mt-4 text-xs text-[var(--color-subtle)]">
                  You can add your nickname and other details later in your set profile.
                </p>
              ) : null}
            </>
          )}
        </div>
      </main>
    </div>
  );
}
