import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getWorkspace } from "@/lib/workspace";
import { Alert, Select, SubmitButton } from "@/components/forms";
import { Card, PageHeader } from "@/components/ui";
import { first } from "@/lib/rows";

export const metadata = { title: "Transfer ownership" };
export const dynamic = "force-dynamic";

export default async function TransferOwnershipPage({
  params,
  searchParams,
}: {
  params: Promise<{ setId: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { setId } = await params;
  const sp = await searchParams;
  const ws = await getWorkspace(setId);
  if (!ws.isOwner) redirect(`/s/${setId}/settings`);
  const supabase = await createClient();

  const { data: set } = await supabase.from("sets").select("owner_id").eq("id", setId).maybeSingle();
  const isOwner = set?.owner_id === ws.userId;

  const { data: members } = await supabase
    .from("set_memberships")
    .select("id, user_id, profiles!set_memberships_user_id_fkey ( display_name )")
    .eq("set_id", setId)
    .eq("status", "active")
    .neq("user_id", ws.userId)
    .limit(5000);
  const options = (members ?? [])
    .map((m) => ({
      value: m.id as string,
      label: (first(m.profiles) as { display_name: string | null } | null)?.display_name ?? "Member",
    }))
    .sort((a, b) => a.label.localeCompare(b.label));

  async function transfer(formData: FormData) {
    "use server";
    const supabase = await createClient();
    const to = String(formData.get("membership_id") ?? "");
    if (!to || formData.get("confirm") !== "TRANSFER") {
      redirect(`/s/${setId}/settings/transfer?error=${encodeURIComponent("Choose a member and type TRANSFER to confirm.")}`);
    }
    const { error } = await supabase.rpc("transfer_set_ownership", { p_set: setId, p_to_membership: to });
    if (error) redirect(`/s/${setId}/settings/transfer?error=${encodeURIComponent(error.message)}`);
    redirect(`/s/${setId}/settings/set?saved=1`);
  }

  return (
    <div className="mx-auto max-w-[76rem]">
      <Link href={`/s/${setId}/settings/set`} className="btn btn-quiet btn-sm mb-4">← Set settings</Link>
      <PageHeader
        eyebrow={ws.set.name}
        title="Transfer ownership"
        description="Make another member the owner of this set. You will keep your membership and any other roles."
      />
      <Card className="max-w-2xl">
        {!isOwner ? (
          <Alert tone="info">Only the current owner of this set can transfer it.</Alert>
        ) : (
          <form action={transfer} className="space-y-4">
            {sp.error ? <Alert tone="error">{sp.error}</Alert> : null}
            <Select label="New owner" name="membership_id" required placeholder="Choose a member" options={options} />
            <div>
              <label className="field-label" htmlFor="confirm">Type TRANSFER to confirm</label>
              <input id="confirm" name="confirm" className="field" autoComplete="off" required pattern="TRANSFER" />
              <p className="mt-1.5 text-xs text-[var(--color-subtle)]">
                The new owner gets full control of the set straight away. This is recorded in the audit log.
              </p>
            </div>
            <SubmitButton pendingLabel="Transferring…">Transfer ownership</SubmitButton>
          </form>
        )}
      </Card>
    </div>
  );
}
