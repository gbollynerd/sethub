import Link from "next/link";
import { isEmail, safeHttpUrl } from "@/lib/validate";
import { instagramHandle, isBusinessCategory, linkedinUrl, parseOfferings } from "@/lib/business";
import { LIMITS, formText } from "@/lib/text-limits";
import { BusinessFields } from "@/components/business/business-fields";
import { IconBriefcase } from "@/components/icons";
import { first } from "@/lib/rows";
import { isoFromCountryName, phoneFromForm } from "@/lib/phone";
import { ensureSaved, failBack } from "@/lib/form-errors";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getUser } from "@/lib/workspace";
import { Card, PageHeader, SectionHeader } from "@/components/ui";
import { SubmitButton } from "@/components/forms";
import { slugify } from "@/lib/slug";

export const metadata = { title: "My business" };
export const dynamic = "force-dynamic";

const SET_ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export default async function BusinessPage({ searchParams }: { searchParams: Promise<{ set?: string; from?: string }> }) {
  const user = await getUser();
  if (!user) redirect("/login");

  const supabase = await createClient();
  const [sp, { data: business }, { data: me }, { data: memberships }] = await Promise.all([
    searchParams,
    supabase.from("businesses").select("*").eq("owner_id", user.id).maybeSingle(),
    supabase.from("profiles").select("country").eq("id", user.id).maybeSingle(),
    supabase.from("set_memberships").select("set_id, sets ( name, institutions ( name ) )").eq("user_id", user.id).eq("status", "active"),
  ]);
  // Numbers without a country code start from the owner's country.
  const country = isoFromCountryName(me?.country as string | null) ?? "NG";

  // Links back to the set's business list: the set they came from, or each set they are in.
  const cameFrom = sp.set ?? sp.from?.match(/^\/s\/([0-9a-f-]{36})/i)?.[1];
  const mine = (memberships ?? []).map((m) => {
    const set = first(m.sets) as { name: string; institutions: unknown } | null;
    const school = first(set?.institutions as { name: string } | { name: string }[] | null)?.name;
    return { id: m.set_id as string, label: [school, set?.name].filter(Boolean).join(", ") };
  });
  const origin = mine.find((m) => m.id === cameFrom);
  const lists = origin ? [origin] : mine;

  async function save(formData: FormData) {
    "use server";
    const supabase = await createClient();
    const me = await getUser();
    if (!me) return;

    const setId = String(formData.get("set") ?? "");
    const back = SET_ID.test(setId) ? `/account/business?set=${setId}` : "/account/business";
    const line = (key: string) => formText(formData.get(key)).slice(0, LIMITS.line).trim();

    const name = line("name");
    if (!name) failBack(back, "Add your business name.");

    const { data: existing } = await supabase
      .from("businesses").select("id, category").eq("owner_id", me.id).maybeSingle();

    const category = line("category");
    if (!isBusinessCategory(category) && category !== existing?.category) failBack(back, "Choose a category from the list.");

    // Say so when a contact detail can't be used, instead of leaving it off the card.
    const phone = phoneFromForm(formData, "phone");
    if (phone === null) failBack(back, "Check your phone number: choose its country, then type the number.");
    const whatsapp = phoneFromForm(formData, "whatsapp");
    if (whatsapp === null) failBack(back, "Check your WhatsApp number: choose its country, then type the number.");
    const email = String(formData.get("email") ?? "").trim();
    if (email && !isEmail(email)) failBack(back, "Check your email address.");
    const websiteText = String(formData.get("website") ?? "").trim();
    const website = safeHttpUrl(websiteText);
    if (websiteText && !website) failBack(back, "Check your website link. It should look like https://yourbusiness.com.");
    const instagramText = String(formData.get("instagram") ?? "").trim();
    const instagram = instagramHandle(instagramText);
    if (instagramText && !instagram) failBack(back, "Check your Instagram name. It should look like @yourbusiness.");
    const linkedinText = String(formData.get("linkedin") ?? "").trim();
    const linkedin = linkedinUrl(linkedinText);
    if (linkedinText && !linkedin) failBack(back, "Check your LinkedIn link. It should start with https://www.linkedin.com/.");

    const payload = {
      owner_id: me.id,
      name,
      slug: `${slugify(name)}-${me.id.slice(0, 6)}`,
      category: category || null,
      description: formText(formData.get("description")).slice(0, LIMITS.description) || null,
      website,
      phone: phone || null,
      email: email || null,
      whatsapp: whatsapp || null,
      instagram: instagram ? `@${instagram}` : null,
      linkedin,
      city: line("city") || null,
      state: line("state") || null,
      country: line("country") || null,
      offerings: parseOfferings(String(formData.get("offerings") ?? "")),
      is_published: Boolean(formData.get("is_published")),
    };

    if (existing) {
      ensureSaved(await supabase.from("businesses").update(payload).eq("id", existing.id).select("id"), back, { expectRows: true });
    } else {
      ensureSaved(await supabase.from("businesses").insert(payload), back);
    }

    redirect(`${back}${back.includes("?") ? "&" : "?"}saved=1`);
  }

  return (
    <div>
      <PageHeader
        eyebrow="Global account"
        title="My business"
        description="List your business once and members of every set you belong to can find it."
        action={lists.length === 1 ? (
          <Link href={`/s/${lists[0].id}/people/businesses`} className="btn btn-ghost btn-sm">
            <IconBriefcase size={15} /> Alumni businesses
          </Link>
        ) : undefined}
      />
      {lists.length > 1 ? (
        <nav className="mb-5 flex flex-wrap items-center gap-2" aria-label="Alumni businesses">
          <span className="text-sm text-[var(--color-muted)]">Alumni businesses in</span>
          {lists.map((l) => (
            <Link key={l.id} href={`/s/${l.id}/people/businesses`} className="btn btn-ghost btn-sm">{l.label}</Link>
          ))}
        </nav>
      ) : null}

      <Card>
        <SectionHeader title="Business details" />
        <form action={save} className="space-y-4">
          {origin ? <input type="hidden" name="set" value={origin.id} /> : null}
          <BusinessFields business={business} country={country} />
          <SubmitButton className="btn btn-primary" pendingLabel="Saving…">
            {business ? "Update my business" : "List my business"}
          </SubmitButton>
        </form>
      </Card>
    </div>
  );
}
