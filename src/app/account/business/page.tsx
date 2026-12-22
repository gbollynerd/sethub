import { LIMITS } from "@/lib/text-limits";
import { safeHttpUrl } from "@/lib/validate";
import { PhoneInput } from "@/components/phone-input";
import { isoFromCountryName, phoneFromForm } from "@/lib/phone";
import { ensureSaved } from "@/lib/form-errors";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getUser } from "@/lib/workspace";
import { Card, PageHeader, SectionHeader } from "@/components/ui";
import { Field, SubmitButton, TextArea, Toggle } from "@/components/forms";
import { slugify } from "@/lib/slug";

export const metadata = { title: "My business" };
export const dynamic = "force-dynamic";

export default async function BusinessPage() {
  const user = await getUser();
  if (!user) redirect("/login");

  const supabase = await createClient();
  const [{ data: business }, { data: me }] = await Promise.all([
    supabase.from("businesses").select("*").eq("owner_id", user.id).maybeSingle(),
    supabase.from("profiles").select("country").eq("id", user.id).maybeSingle(),
  ]);
  // Numbers without a country code start from the owner's country.
  const country = isoFromCountryName(me?.country as string | null) ?? "NG";

  async function save(formData: FormData) {
    "use server";
    const supabase = await createClient();
    const me = await getUser();
    if (!me) return;

    const name = String(formData.get("name") ?? "").trim();
    if (!name) return;

    const payload = {
      owner_id: me.id,
      name,
      slug: `${slugify(name)}-${me.id.slice(0, 6)}`,
      category: String(formData.get("category") ?? "").trim() || null,
      description: String(formData.get("description") ?? "").trim() || null,
      website: safeHttpUrl(String(formData.get("website") ?? "")),
      phone: phoneFromForm(formData, "phone") || null,
      email: String(formData.get("email") ?? "").trim() || null,
      whatsapp: phoneFromForm(formData, "whatsapp") || null,
      instagram: String(formData.get("instagram") ?? "").trim() || null,
      city: String(formData.get("city") ?? "").trim() || null,
      state: String(formData.get("state") ?? "").trim() || null,
      offerings: String(formData.get("offerings") ?? "")
        .split(",")
        .map((o) => o.trim())
        .filter(Boolean),
      is_published: Boolean(formData.get("is_published")),
    };

    const { data: existing } = await supabase
      .from("businesses").select("id").eq("owner_id", me.id).maybeSingle();

    if (existing) {
      ensureSaved(await supabase.from("businesses").update(payload).eq("id", existing.id).select("id"), "/account/business", { expectRows: true });
    } else {
      ensureSaved(await supabase.from("businesses").insert(payload), "/account/business");
    }

    redirect("/account/business?saved=1");
  }

  return (
    <div>
      <PageHeader
        eyebrow="Global account"
        title="My business"
        description="List your business once and members of every set you belong to can find it."
      />

      <Card>
        <SectionHeader title="Business details" />
        <form action={save} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Business name" name="name" required defaultValue={business?.name ?? ""} />
            <Field label="Category" name="category" defaultValue={business?.category ?? ""} placeholder="Interior design" />
          </div>
          <TextArea
            label="What you do" name="description" rows={3} maxLength={LIMITS.description}
            defaultValue={business?.description ?? ""}
            placeholder="Two or three sentences a classmate could forward to someone else"
          />
          <Field
            label="Products & services" name="offerings" maxLength={LIMITS.list}
            defaultValue={(business?.offerings ?? []).join(", ")}
            placeholder="Space planning, furniture sourcing, project management"
            hint="Separate them with commas."
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <PhoneInput name="phone" id="biz-phone" label="Phone" defaultValue={business?.phone ?? ""} defaultCountry={country} />
            <PhoneInput name="whatsapp" id="biz-whatsapp" label="WhatsApp" defaultValue={business?.whatsapp ?? ""} defaultCountry={country} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Email" name="email" type="email" defaultValue={business?.email ?? ""} />
            <Field label="Website" name="website" type="url" defaultValue={business?.website ?? ""} />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Instagram" name="instagram" defaultValue={business?.instagram ?? ""} placeholder="@handle" />
            <Field label="City" name="city" defaultValue={business?.city ?? ""} />
            <Field label="State" name="state" defaultValue={business?.state ?? ""} />
          </div>
          <Toggle
            label="List it in my sets' business directories" name="is_published"
            defaultChecked={business?.is_published ?? true}
          />
          <SubmitButton className="btn btn-primary" pendingLabel="Saving…">
            {business ? "Update my business" : "List my business"}
          </SubmitButton>
        </form>
      </Card>
    </div>
  );
}
