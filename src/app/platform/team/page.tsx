import { createClient } from "@/lib/supabase/server";
import { getUser } from "@/lib/workspace";
import { requirePlatform } from "@/lib/platform";
import { PlatformShell } from "@/components/platform/platform-shell";
import { TeamManager, type TeamMember } from "@/components/platform/team-manager";

export const metadata = { title: "Admin team · SetHub admin" };
export const dynamic = "force-dynamic";

export default async function PlatformTeamPage() {
  const access = await requirePlatform("team.manage");
  const supabase = await createClient();
  const [user, { data }] = await Promise.all([getUser(), supabase.rpc("platform_team")]);
  return (
    <PlatformShell access={access} active="team" title="Admin team"
      intro="People who help run SetHub. Give each one only what they need. Admins stay invisible inside the sets they open, unless they're also a member there.">
      <TeamManager team={(data ?? []) as TeamMember[]} me={user?.id ?? ""} access={access} />
    </PlatformShell>
  );
}
