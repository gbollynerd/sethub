import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { can, getWorkspace } from "@/lib/workspace";
import { PageHeader } from "@/components/ui";
import { PaymentAccountsManager, type PaymentAccount } from "@/components/finance/payment-accounts-manager";

export const metadata = { title: "Payment accounts" };
export const dynamic = "force-dynamic";

/**
 * Where members send money. Shown to members on Dues & payments; changed
 * here by the owner and finance officers (treasurer, financial secretary).
 */
export default async function PaymentAccountsPage({
  params,
  searchParams,
}: {
  params: Promise<{ setId: string }>;
  searchParams: Promise<{ back?: string }>;
}) {
  const { setId } = await params;
  const { back: backRaw } = await searchParams;
  // Only ever send people back to this set's dues forms.
  const back = backRaw && backRaw.startsWith(`/s/${setId}/finances/dues/`) && !backRaw.includes("//") ? backRaw : null;
  const ws = await getWorkspace(setId);
  if (!(ws.isOwner || can(ws, "finance.statements"))) redirect(`/s/${setId}/finances/my-dues`);

  const supabase = await createClient();
  const { data } = await supabase
    .from("finance_accounts")
    .select("id, name, kind, bank_name, account_name, account_number, currency, is_primary, is_active")
    .eq("set_id", setId)
    .is("department_id", null)
    .order("is_primary", { ascending: false })
    .order("created_at");

  return (
    <div className="mx-auto max-w-[76rem]">
      <PageHeader
        eyebrow={`Manage set · Finances · ${ws.set.name}`}
        title="Payment accounts"
        description="Where members send dues, levies and donations. Every member sees the active accounts on their Dues & payments page."
        action={
          <Link href={`/s/${setId}/finances/my-dues`} className="btn btn-ghost btn-sm">See what members see</Link>
        }
      />
      {back ? (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-md)] bg-[var(--color-brand-soft)] px-4 py-3">
          <p className="text-sm text-[var(--color-brand-dark)]">
            Add the account your due should be paid into, then go back and pick it.
          </p>
          <Link href={back} className="btn btn-primary btn-sm">
            {back.endsWith("/new") ? "Back to creating dues" : "Back to the due"}
          </Link>
        </div>
      ) : null}
      <PaymentAccountsManager setId={setId} accounts={(data ?? []) as PaymentAccount[]} currency={ws.set.currency || "NGN"} />
      <p className="mt-6 text-xs leading-relaxed text-[var(--color-subtle)]">
        Only the set owner, treasurer and financial secretary can change these. Double-check numbers before saving:
        members copy them straight into their banking app.
      </p>
    </div>
  );
}
