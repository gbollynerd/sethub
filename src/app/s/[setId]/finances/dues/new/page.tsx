import Link from "next/link";
import { currencyFrom, currencyOptions } from "@/lib/currencies";
import { DueDateCheck } from "@/components/finance/due-date-check";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { can, getWorkspace } from "@/lib/workspace";
import { Card } from "@/components/ui";
import { Field, Select, SubmitButton, TextArea, Toggle } from "@/components/forms";
import { DuesScopeFields } from "@/components/finance/dues-scope-fields";
import { first } from "@/lib/rows";
import { setPayAccounts } from "@/lib/payment-accounts";
import { NoPayAccount, PayToAccountField } from "@/components/finance/pay-to-account-field";
import { FormErrorBanner } from "@/components/form-error-banner";
import { Suspense } from "react";

export const metadata = { title: "Create dues" };
export const dynamic = "force-dynamic";

const FREQUENCIES = [
  { value: "one_time", label: "One-time" },
  { value: "monthly", label: "Monthly" },
  { value: "quarterly", label: "Quarterly" },
  { value: "biannual", label: "Twice a year" },
  { value: "annual", label: "Annual" },
  { value: "levy", label: "Levy" },
];

export default async function NewDuesPage({ params }: { params: Promise<{ setId: string }> }) {
  const { setId } = await params;
  const ws = await getWorkspace(setId);
  if (!can(ws, "finance.dues_manage")) redirect(`/s/${setId}/finances/dues`);

  if (ws.set.status !== "verified") {
    return (
      <div className="mx-auto max-w-2xl">
        <Link href={`/s/${setId}/finances/dues`} className="btn btn-quiet btn-sm mb-4">← Back to dues</Link>
        <Card>
          <h1 className="t-h2">Dues unlock after verification</h1>
          <p className="mt-2 text-sm leading-relaxed text-[var(--color-muted)]">
            To protect classmates from paying the wrong person, a set can only collect money once SetHub has confirmed who runs it.
            {ws.isOwner ? " Request verification from the Verification page." : " Ask the set owner to request verification."}
          </p>
          <Link href={`/s/${setId}/settings/verification`} className="btn btn-primary btn-sm mt-5">
            {ws.isOwner ? "Request verification" : "See verification status"}
          </Link>
        </Card>
      </div>
    );
  }

  const supabase = await createClient();
  const { data: members } = await supabase
    .from("set_memberships")
    .select("id, nickname, course, profiles!set_memberships_user_id_fkey ( display_name, avatar_url )")
    .eq("set_id", setId)
    .eq("status", "active")
    .limit(500);

  const accounts = await setPayAccounts(supabase, setId);
  const canManageAccounts = ws.isOwner || can(ws, "finance.statements");
  const back = `/s/${setId}/finances/dues/new`;

  const pickable = (members ?? []).map((m) => {
    const prof = first(m.profiles) as
      | { display_name: string | null; avatar_url: string | null }
      | null;
    return {
      id: m.id as string,
      name: prof?.display_name ?? (m.nickname as string | null) ?? "Member",
      avatar: prof?.avatar_url ?? null,
      sub: (m.course as string | null) ?? (m.nickname as string | null),
    };
  });

  async function createDues(formData: FormData) {
    "use server";
    const workspace = await getWorkspace(setId);
    if (!can(workspace, "finance.dues_manage")) redirect(`/s/${setId}/finances/dues`);

    const title = String(formData.get("title") ?? "").trim();
    const amount = Number(formData.get("amount"));
    if (!title || !amount || amount <= 0) return;

    const scope = String(formData.get("scope") ?? "all");
    const departmentId = scope === "department" ? String(formData.get("department_id") ?? "") || null : null;
    if (scope === "department" && !departmentId) return;

    const dueDate = String(formData.get("due_date") ?? "") || null;
    const supabase = await createClient();

    // The account must be one of the set's active payment accounts.
    const accountId = String(formData.get("account_id") ?? "");
    const payInto = (await setPayAccounts(supabase, setId)).find((a) => a.id === accountId);
    if (!payInto) {
      redirect(`/s/${setId}/finances/dues/new?formError=${encodeURIComponent("Choose the account members should pay into.")}`);
    }

    const { data: due, error } = await supabase
      .from("dues")
      .insert({
        set_id: setId,
        department_id: departmentId,
        title,
        description: String(formData.get("description") ?? "").trim() || null,
        frequency: String(formData.get("frequency") ?? "annual"),
        amount,
        currency: currencyFrom(formData.get("currency"), workspace.set.currency || "NGN"),
        period_label: String(formData.get("period_label") ?? "").trim() || null,
        due_date: dueDate,
        is_mandatory: Boolean(formData.get("is_mandatory")),
        allow_partial: Boolean(formData.get("allow_partial")),
        applies_to: scope,
        account_id: payInto.id,
        status: "open",
        created_by: workspace.userId,
      })
      .select("id")
      .single();

    if (error || !due) redirect(`/s/${setId}/finances/dues/new`);

    let membershipIds: string[] = [];
    if (scope === "custom") {
      membershipIds = formData.getAll("member_ids").map(String).filter(Boolean);
    } else {
      let q = supabase.from("set_memberships").select("id").eq("set_id", setId).eq("status", "active");
      if (departmentId) q = q.eq("department_id", departmentId);
      const { data: matched } = await q;
      membershipIds = (matched ?? []).map((m) => m.id as string);
    }

    if (membershipIds.length) {
      const rows = membershipIds.map((mid) => ({
        dues_id: due.id,
        membership_id: mid,
        amount_due: amount,
        due_date: dueDate,
      }));
      await supabase.from("dues_assignments").insert(rows);
    }

    redirect(`/s/${setId}/finances/dues/${due.id}`);
  }

  return (
    <div className="mx-auto max-w-2xl">
      <Link href={`/s/${setId}/finances/dues`} className="btn btn-quiet btn-sm mb-4">← Back to dues</Link>
      <h1 className="t-h1">Create dues</h1>
      <p className="t-lead mb-7 mt-2">
        Assignments are created immediately for whoever this applies to — each member sees their balance on their dues page.
      </p>

      <Suspense fallback={null}><div className="mb-4"><FormErrorBanner /></div></Suspense>
      {!accounts.length ? (
        <NoPayAccount setId={setId} canManageAccounts={canManageAccounts} back={back} />
      ) : (
      <Card>
        <form action={createDues} className="space-y-6">
          <section className="space-y-4">
            <Field label="Title" name="title" required placeholder="2026 annual dues" />
            <TextArea label="Description" name="description" rows={2} />
            <div className="grid gap-4 sm:grid-cols-2">
              <Select label="Frequency" name="frequency" options={FREQUENCIES} defaultValue="annual" />
              <Field label="Period label" name="period_label" placeholder="e.g. 2026, Q1 2026" />
            </div>
          </section>

          <section className="space-y-4 border-t border-[var(--color-line)] pt-6">
            <PayToAccountField setId={setId} accounts={accounts} canManageAccounts={canManageAccounts} back={back} />
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Amount per member" name="amount" type="number" min={0} step="0.01" required />
              <Select label="Currency" name="currency" defaultValue={ws.set.currency || "NGN"} options={currencyOptions(ws.set.currency)} />
            </div>
            <Field
              label="Due date (recommended)" name="due_date" type="date"
              hint="After this date members see it as overdue and get nudged to pay. Leave it empty only for open-ended collections."
            />
            <DueDateCheck action="Create" />
            <div className="grid gap-3 sm:grid-cols-2">
              <Toggle label="Mandatory" name="is_mandatory" defaultChecked hint="Shown as required, not optional, to members." />
              <Toggle label="Allow partial payments" name="allow_partial" defaultChecked />
            </div>
          </section>

          <section className="border-t border-[var(--color-line)] pt-6">
            <DuesScopeFields
              departments={ws.departments.map((d) => ({ value: d.id, label: d.name }))}
              members={pickable}
            />
          </section>

          <SubmitButton className="btn btn-primary" pendingLabel="Creating…">Create dues</SubmitButton>
        </form>
      </Card>
      )}
    </div>
  );
}
