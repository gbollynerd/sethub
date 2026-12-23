import { Field, Select, TextArea, Toggle } from "@/components/forms";
import { PhoneInput } from "@/components/phone-input";
import { OfferingsInput } from "@/components/business/offerings-input";
import { BUSINESS_CATEGORIES, NIGERIAN_STATES, isBusinessCategory } from "@/lib/business";
import { COUNTRIES } from "@/lib/countries";
import { LIMITS } from "@/lib/text-limits";

type Values = Partial<Record<
  "name" | "category" | "description" | "phone" | "whatsapp" | "email" | "website" | "instagram" | "linkedin" | "city" | "state" | "country",
  string | null
>> & { offerings?: string[] | null; is_published?: boolean | null };

const GROUPS = BUSINESS_CATEGORIES.map((g) => ({ label: g.group, options: g.items.map((i) => ({ value: i, label: i })) }));

export function BusinessFields({ business, country }: { business: Values | null; country: string }) {
  // A category typed before there was a list stays available until it is changed.
  const older = business?.category && !isBusinessCategory(business.category) ? [{ value: business.category, label: business.category }] : [];
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Business name" name="name" required defaultValue={business?.name ?? ""} />
        <Select label="Category" name="category" required placeholder="Choose a category…" options={older} groups={GROUPS} defaultValue={business?.category ?? ""} />
      </div>
      <TextArea
        label="What you do" name="description" rows={3} maxLength={LIMITS.description}
        defaultValue={business?.description ?? ""}
        placeholder="Two or three sentences a classmate could forward to someone else"
      />
      <OfferingsInput name="offerings" defaultValue={business?.offerings ?? []} />
      <div className="grid gap-4 sm:grid-cols-2">
        <PhoneInput name="phone" id="biz-phone" label="Phone" defaultValue={business?.phone ?? ""} defaultCountry={country} />
        <PhoneInput name="whatsapp" id="biz-whatsapp" label="WhatsApp" defaultValue={business?.whatsapp ?? ""} defaultCountry={country} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Email" name="email" type="email" defaultValue={business?.email ?? ""} />
        <Field label="Website" name="website" type="url" defaultValue={business?.website ?? ""} placeholder="https://" />
        <Field label="Instagram" name="instagram" defaultValue={business?.instagram ?? ""} placeholder="@yourbusiness"
          pattern={"\\s*(@?[A-Za-z0-9._]{1,30}|(https?:\\/\\/)?(www\\.|m\\.)?instagram\\.com\\/.+)\\s*"} hint="Your Instagram name or a link to it."
        />
        <Field
          label="LinkedIn page" name="linkedin" type="url" defaultValue={business?.linkedin ?? ""}
          placeholder="https://www.linkedin.com/company/…" hint="Paste the link to the business's page on linkedin.com."
          pattern={"\\s*https?:\\/\\/([a-z]+\\.)?linkedin\\.com\\/.+"}
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="City" name="city" defaultValue={business?.city ?? ""} />
        <Field label="State" name="state" defaultValue={business?.state ?? ""} suggestions={NIGERIAN_STATES} />
        <Select label="Country" name="country" options={COUNTRIES} defaultValue={business?.country ?? "Nigeria"} placeholder="Choose…" />
      </div>
      <Toggle
        label="List it in my sets' business directories" name="is_published"
        defaultChecked={business?.is_published ?? true}
        hint="Members of your sets will see everything above except your phone number."
      />
    </>
  );
}
