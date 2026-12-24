import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requirePlatform } from "@/lib/platform";
import { holds } from "@/lib/platform-perms";
import { PlatformShell } from "@/components/platform/platform-shell";
import { NewSetForm } from "@/components/platform/new-set-form";

export const metadata = { title: "New set · SetHub admin" };
export const dynamic = "force-dynamic";

export default async function PlatformNewSetPage({ searchParams }: { searchParams: Promise<{ school?: string }> }) {
  const access = await requirePlatform("sets.create");
  const { school } = await searchParams;
  const { data } = await (await createClient()).from("institutions").select("id, name, city, state").eq("is_active", true).order("name").limit(10000);
  const schools = (data ?? []).map((i) => ({ id: i.id as string, name: i.name as string, place: [i.city, i.state].filter(Boolean).join(", ") }));
  return (
    <PlatformShell access={access} active="sets" title="New set" intro="Set one up for a class. You won't be added as a member."
      action={<Link href="/platform/sets?show=sets" className="btn btn-quiet btn-sm">← All sets</Link>}>
      <NewSetForm schools={schools} initial={schools.find((s) => s.id === school) ?? null} canVerify={holds(access, "sets.verify")} canOpen={holds(access, "sets.manage")} canAddSchool={holds(access, "schools.manage")} />
    </PlatformShell>
  );
}
