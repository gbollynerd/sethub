import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getWorkspace } from "@/lib/workspace";
import { Alert, SubmitButton, TextArea } from "@/components/forms";
import { Badge, Card, PageHeader } from "@/components/ui";
import { formatDate } from "@/lib/format";
import { CancelDeletionRequest } from "@/components/admin/cancel-deletion-request";

export const metadata = { title: "Delete this set" };
export const dynamic = "force-dynamic";

/**
 * The owner can't delete a set outright — it holds everyone's posts, photos and
 * payment records. They send SetHub a request with a reason; a SetHub admin
 * deletes the set or declines with a note.
 */
export default async function DeleteSetPage({
  params,
  searchParams,
}: {
  params: Promise<{ setId: string }>;
  searchParams: Promise<{ error?: string; sent?: string }>;
}) {
  const { setId } = await params;
  const sp = await searchParams;
  const ws = await getWorkspace(setId);
  if (!ws.isOwner) redirect(`/s/${setId}/settings`);
  const supabase = await createClient();

  const { data: rows } = await supabase
    .from("set_deletion_requests")
    .select("id, reason, status, review_note, created_at, reviewed_at")
    .eq("set_id", setId)
    .order("created_at", { ascending: false })
    .limit(5);
  const pending = (rows ?? []).find((r) => r.status === "pending");
  const lastDeclined = (rows ?? []).find((r) => r.status === "declined");

  async function request(formData: FormData) {
    "use server";
    const supabase = await createClient();
    const reason = String(formData.get("reason") ?? "").trim();
    const { error } = await supabase.rpc("request_set_deletion", { p_set: setId, p_reason: reason });
    if (error) redirect(`/s/${setId}/settings/delete?error=${encodeURIComponent(error.message)}`);
    redirect(`/s/${setId}/settings/delete?sent=1`);
  }

  return (
    <div className="mx-auto max-w-[76rem]">
      <Link href={`/s/${setId}/settings/set`} className="btn btn-quiet btn-sm mb-4">← Set settings</Link>
      <PageHeader
        eyebrow={ws.set.name}
        title="Delete this set"
        description="Deleting removes the set for everyone: channels, posts, photos, events, elections, dues and payment records. Members keep their SetHub accounts and any other sets they belong to."
      />

      <div className="max-w-2xl space-y-4">
        <p className="rounded-[var(--radius-md)] bg-[var(--color-critical-soft)] px-4 py-3 text-sm text-[var(--color-critical-ink)] sm:hidden">
          Deleting removes the set for everyone: channels, posts, photos, events, elections, dues and payment records.
          Members keep their SetHub accounts.
        </p>
        {sp.error ? <Alert tone="error">{sp.error}</Alert> : null}
        {sp.sent ? <Alert tone="success">Request sent. SetHub will review it and let you know.</Alert> : null}

        {!ws.isOwner ? (
          <Card>
            <p className="text-sm text-[var(--color-muted)]">Only the set owner can ask for the set to be deleted.</p>
          </Card>
        ) : pending ? (
          <Card>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <p className="font-display font-semibold">Waiting for SetHub</p>
              <Badge tone="caution">Requested {formatDate(pending.created_at as string)}</Badge>
            </div>
            <p className="mt-2 text-sm text-[var(--color-muted)]">Your reason:</p>
            <p className="mt-1 whitespace-pre-wrap text-sm">{pending.reason as string}</p>
            <p className="mt-3 text-sm text-[var(--color-muted)]">
              The set works as normal until SetHub decides. Changed your mind? Withdraw the request.
            </p>
            <div className="mt-4">
              <CancelDeletionRequest setId={setId} />
            </div>
          </Card>
        ) : (
          <Card>
            {lastDeclined ? (
              <div className="mb-4 rounded-[var(--radius-md)] bg-[var(--color-surface-2)] p-3 text-sm">
                <p className="font-semibold">Your last request was declined{lastDeclined.reviewed_at ? ` on ${formatDate(lastDeclined.reviewed_at as string)}` : ""}</p>
                {lastDeclined.review_note ? <p className="mt-1 text-[var(--color-muted)]">{lastDeclined.review_note as string}</p> : null}
              </div>
            ) : null}
            <form action={request} className="space-y-4">
              <TextArea
                label="Why should this set be deleted?"
                name="reason"
                required
                rows={4}
                maxLength={2000}
                placeholder="For example: this is a duplicate of our main set, or it was created by mistake."
                hint="SetHub reads this before deciding. If you're handing the set over instead, transfer ownership."
              />
              <div className="flex flex-wrap items-center gap-3">
                <SubmitButton className="btn btn-danger-solid" pendingLabel="Sending…">Send deletion request</SubmitButton>
                <Link href={`/s/${setId}/settings/transfer`} className="btn btn-ghost">Transfer ownership instead</Link>
              </div>
            </form>
          </Card>
        )}
      </div>
    </div>
  );
}
