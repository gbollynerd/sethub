import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { can, getWorkspace } from "@/lib/workspace";
import { PageHeader } from "@/components/ui";
import { PaymentAccountsManager, type PaymentAccount } from "@/components/finance/payment-accounts-manager";

export const metadata = { title: "Payment accounts" };
export const dynamic = "force-dynamic";

/**
 * Where members send money. Shown to members on My dues & payments; changed
 * here by the owner and finance officers (treasurer, financial secretary).
 */
export default async function PaymentAccountsPage({ params }: { params: Promise<{ setId: string }> }) {
  const { setId } = await params;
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
    <div className="mx-auto max-w-[52rem]">
      <PageHeader
        eyebrow={`Manage set · Finances · ${ws.set.name}`}
        title="Payment accounts"
        description="Where members send dues, levies and donations. Every member sees the active accounts on their My dues & payments page."
        action={
          <Link href={`/s/${setId}/finances/my-dues`} className="btn btn-ghost btn-sm">See what members see</Link>
        }
      />
      <PaymentAccountsManager setId={setId} accounts={(data ?? []) as PaymentAccount[]} currency={ws.set.currency || "NGN"} />
      <p className="mt-6 text-xs leading-relaxed text-[var(--color-subtle)]">
        Only the set owner, treasurer and financial secretary can change these. Double-check numbers before saving:
        members copy them straight into their banking app.
      </p>
    </div>
  );
}
