import Link from "next/link";
import { ensureSaved } from "@/lib/form-errors";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { can, getWorkspace } from "@/lib/workspace";
import { Badge, Card, PageHeader, SectionHeader } from "@/components/ui";
import { Alert, Field, Select, SubmitButton, TextArea, Toggle } from "@/components/forms";
import { SetLogoSettings } from "@/components/admin/set-logo-settings";
import { IconDepartment, IconLock, IconShield, IconTrash } from "@/components/icons";

export const metadata = { title: "Set details" };
export const dynamic = "force-dynamic";

const JOIN_POLICIES = [
  { value: "open", label: "Open — anyone who finds the set can join" },
  { value: "request", label: "Request — an administrator approves each person" },
  { value: "invite_only", label: "Invite only — a link or code is required" },
  { value: "closed", label: "Closed — not accepting new members" },
];

const CURRENCIES = [
  { value: "NGN", label: "Nigerian Naira (₦)" },
  { value: "GHS", label: "Ghanaian Cedi (₵)" },
  { value: "KES", label: "Kenyan Shilling (KSh)" },
  { value: "ZAR", label: "South African Rand (R)" },
  { value: "USD", label: "US Dollar ($)" },
  { value: "GBP", label: "Pound Sterling (£)" },
  { value: "EUR", label: "Euro (€)" },
];

export default async function SetSettingsPage({
  params,
  searchParams,
}: {
  params: Promise<{ setId: string }>;
  searchParams: Promise<{ saved?: string }>;
}) {
  const { setId } = await params;
  const { saved } = await searchParams;
  const ws = await getWorkspace(setId);
  const canManage = can(ws, "settings.manage");
  if (!canManage) redirect(`/s/${setId}/settings`);

  // Fields the workspace doesn't load, so the form starts from what's saved.
  const supabase = await createClient();
  const { data: details } = await supabase
    .from("sets")
    .select("description, discoverable")
    .eq("id", setId)
    .single();

  async function saveSettings(formData: FormData) {
    "use server";
    const supabase = await createClient();
    const workspace = await getWorkspace(setId);
    if (!can(workspace, "settings.manage")) return;

    ensureSaved(await supabase
      .from("sets")
      .update({
        name: String(formData.get("name") ?? "").trim(),
        description: String(formData.get("description") ?? "").trim() || null,
        motto: String(formData.get("motto") ?? "").trim() || null,
        join_policy: String(formData.get("join_policy") ?? "request"),
        currency: String(formData.get("currency") ?? "NGN"),
        discoverable: Boolean(formData.get("discoverable")),
        departments_enabled: Boolean(formData.get("departments_enabled")),
        department_required: Boolean(formData.get("department_required")),
      })
      .eq("id", setId).select("id"), `/s/${setId}/settings/set`, { expectRows: true });

    await supabase.rpc("log_audit", {
      p_set: setId,
      p_action: "set.settings_updated",
      p_entity_type: "set",
      p_entity_id: setId,
      p_label: null,
      p_summary: "Set settings changed",
      p_dept: null,
      p_before: null,
      p_after: null,
    });

    redirect(`/s/${setId}/settings/set?saved=1`);
  }

  return (
    <div className="mx-auto max-w-[76rem]">
      <PageHeader
        eyebrow={ws.set.institution.name}
        title="Set details"
        description="How this community presents itself, who can get in, and whether it runs departments."
      />
      <Link href={`/s/${setId}/settings`} className="btn btn-quiet btn-sm -mt-3 mb-4">← All settings</Link>
      {saved ? (
        <div className="mb-4"><Alert tone="success">Settings saved.</Alert></div>
      ) : null}

      {!canManage ? (
        <Card>
          <div className="flex items-start gap-3">
            <IconLock size={20} className="mt-0.5 shrink-0 text-[var(--color-subtle)]" />
            <div>
              <p className="font-display text-sm font-semibold">Only administrators can change set settings</p>
              <p className="mt-1 text-sm leading-relaxed text-[var(--color-muted)]">
                You can still edit your own profile in this set, and your notification preferences.
              </p>
              <Link href={`/s/${setId}/settings/profile`} className="btn btn-primary btn-sm mt-4">
                Edit my set profile
              </Link>
            </div>
          </div>
        </Card>
      ) : (
        <div className="space-y-6">
          <Card>
            <SectionHeader title="Logo" hint="Shown in the menu, the top bar, invites and the join page" />
            <SetLogoSettings
              setId={setId}
              schoolName={ws.set.institution.name}
              initialSetLogo={ws.set.logo_url}
              initialSchoolLogo={ws.set.institution.logo_url}
              initialChoice={ws.set.logo_choice === "set" ? "set" : "school"}
            />
          </Card>

          <Card>
            <SectionHeader title="Identity" hint="What members and prospective members see" />
            <form action={saveSettings} className="space-y-4">
              <Field label="Set name" name="name" required defaultValue={ws.set.name} hint="Usually “Class of 2012”." />
              <Field label="Motto" name="motto" defaultValue={ws.set.motto ?? ""} placeholder="Once a Falcon, always a Falcon" />
              <TextArea
                label="Description" name="description" rows={3}
                defaultValue={(details?.description as string | null) ?? ""}
                placeholder="Who this set is and what it does"
              />

              <div className="grid gap-4 sm:grid-cols-2">
                <Select label="Who can join" name="join_policy" options={JOIN_POLICIES} defaultValue={ws.set.join_policy} />
                <Select label="Currency" name="currency" options={CURRENCIES} defaultValue={ws.set.currency} />
              </div>

              <Toggle
                label="Discoverable in the directory" name="discoverable"
                defaultChecked={Boolean(details?.discoverable)}
                hint="Other alumni searching for your school can find this set and request to join."
              />

              <div className="rounded-[var(--radius-md)] border border-[var(--color-line)] p-4">
                <p className="flex items-center gap-2 font-display text-sm font-semibold">
                  <IconDepartment size={16} className="text-[var(--color-brand-dark)]" /> Departments
                </p>
                <p className="mt-1.5 text-sm leading-relaxed text-[var(--color-muted)]">
                  University, polytechnic and college sets usually want these on: each department
                  becomes a closed community with its own channels, announcements, events and dues.
                  Secondary school sets normally leave them off.
                </p>
                <div className="mt-3.5 space-y-2.5">
                  <Toggle
                    label="Enable department sub-communities" name="departments_enabled"
                    defaultChecked={ws.set.departments_enabled}
                  />
                  <Toggle
                    label="Require a department at sign-up" name="department_required"
                    defaultChecked={ws.set.department_required}
                    hint="New members must pick their department before they finish joining."
                  />
                </div>
                {ws.set.departments_enabled ? (
                  <Link href={`/s/${setId}/departments`} className="btn btn-ghost btn-sm mt-3.5">
                    Manage the {ws.departments.length} departments
                  </Link>
                ) : null}
              </div>

              <SubmitButton className="btn btn-primary" pendingLabel="Saving…">Save settings</SubmitButton>
            </form>
          </Card>

          <Card>
            <SectionHeader title="Verification & ownership" />
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--color-line)] p-4">
                <div className="min-w-0">
                  <p className="font-display text-sm font-semibold">Set verification</p>
                  <p className="mt-0.5 text-sm text-[var(--color-muted)]">
                    Verified sets get a badge and rank higher in the directory.
                  </p>
                </div>
                <Badge tone={ws.set.status === "verified" ? "positive" : "caution"}>
                  {ws.set.status === "verified" ? "Verified" : "Pending review"}
                </Badge>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--color-line)] p-4">
                <div className="min-w-0">
                  <p className="flex items-center gap-2 font-display text-sm font-semibold">
                    <IconShield size={15} className="text-[var(--color-brand-dark)]" /> Ownership
                  </p>
                  <p className="mt-0.5 text-sm text-[var(--color-muted)]">
                    Each set has one owner. You can transfer ownership to someone else, for example
                    a new president. Transfers are recorded.
                  </p>
                </div>
                {ws.isOwner ? (
                  <Link href={`/s/${setId}/settings/transfer`} className="btn btn-ghost btn-sm shrink-0">
                    Transfer ownership
                  </Link>
                ) : (
                  <Badge>Owner only</Badge>
                )}
              </div>

              {ws.isOwner ? (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[color-mix(in_srgb,var(--color-critical-ink)_25%,transparent)] p-4">
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 font-display text-sm font-semibold text-[var(--color-critical-ink)]">
                      <IconTrash size={15} /> Delete this set
                    </p>
                    <p className="mt-0.5 text-sm text-[var(--color-muted)]">
                      Ask SetHub to delete the set and everything in it. You&apos;ll give a reason, and SetHub reviews it first.
                    </p>
                  </div>
                  <Link href={`/s/${setId}/settings/delete`} className="btn btn-ghost btn-sm shrink-0 text-[var(--color-critical-ink)]">
                    Ask to delete
                  </Link>
                </div>
              ) : null}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
