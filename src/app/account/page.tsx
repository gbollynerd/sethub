import { LIMITS, formText } from "@/lib/text-limits";
import { FocusField } from "@/components/focus-field";
import { safeHttpUrl } from "@/lib/validate";
import { ensureSaved, failBack } from "@/lib/form-errors";
import { isoFromCountryName, phoneFromForm } from "@/lib/phone";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCommunities, getUser } from "@/lib/workspace";
import { Card, PageHeader, SectionHeader } from "@/components/ui";
import { Field, Select, SubmitButton, TextArea } from "@/components/forms";
import { IconLock } from "@/components/icons";
import { ProfilePhotoUploader } from "@/components/account/profile-photo-uploader";
import { PhoneWhatsappFields } from "@/components/account/phone-whatsapp-fields";
import { YourData } from "@/components/account/your-data";

export const metadata = { title: "My account" };
export const dynamic = "force-dynamic";

const EMPLOYMENT = [
  { value: "employed", label: "Employed" },
  { value: "self_employed", label: "Self-employed" },
  { value: "business_owner", label: "Business owner" },
  { value: "seeking", label: "Looking for work" },
  { value: "unemployed", label: "Unemployed" },
  { value: "student", label: "Student" },
  { value: "retired", label: "Retired" },
  { value: "other", label: "Other" },
];

const PRIVACY = [
  { value: "public", label: "Everyone on SetHub" },
  { value: "set_members", label: "Members of my sets" },
  { value: "department", label: "My department only" },
  { value: "admins", label: "Administrators only" },
  { value: "private", label: "Only me" },
];

const COUNTRY_CODES = [
  "AF", "AL", "DZ", "AD", "AO", "AG", "AR", "AM", "AU", "AT", "AZ", "BS", "BH", "BD", "BB", "BY", "BE", "BZ", "BJ", "BT", "BO", "BA", "BW", "BR", "BN", "BG", "BF", "BI", "CV", "KH", "CM", "CA", "CF", "TD", "CL", "CN", "CO", "KM", "CG", "CD", "CR", "CI", "HR", "CU", "CY", "CZ", "DK", "DJ", "DM", "DO", "EC", "EG", "SV", "GQ", "ER", "EE", "SZ", "ET", "FJ", "FI", "FR", "GA", "GM", "GE", "DE", "GH", "GR", "GD", "GT", "GN", "GW", "GY", "HT", "HN", "HU", "IS", "IN", "ID", "IR", "IQ", "IE", "IL", "IT", "JM", "JP", "JO", "KZ", "KE", "KI", "KW", "KG", "LA", "LV", "LB", "LS", "LR", "LY", "LI", "LT", "LU", "MG", "MW", "MY", "MV", "ML", "MT", "MH", "MR", "MU", "MX", "FM", "MD", "MC", "MN", "ME", "MA", "MZ", "MM", "NA", "NR", "NP", "NL", "NZ", "NI", "NE", "NG", "KP", "MK", "NO", "OM", "PK", "PW", "PS", "PA", "PG", "PY", "PE", "PH", "PL", "PT", "QA", "RO", "RU", "RW", "KN", "LC", "VC", "WS", "SM", "ST", "SA", "SN", "RS", "SC", "SL", "SG", "SK", "SI", "SB", "SO", "ZA", "KR", "SS", "ES", "LK", "SD", "SR", "SE", "CH", "SY", "TW", "TJ", "TZ", "TH", "TL", "TG", "TO", "TT", "TN", "TR", "TM", "TV", "UG", "UA", "AE", "GB", "US", "UY", "UZ", "VU", "VA", "VE", "VN", "YE", "ZM", "ZW",
];

const regionNames = new Intl.DisplayNames(["en"], { type: "region" });
const COUNTRIES = COUNTRY_CODES.map((code) => {
  const country = regionNames.of(code) ?? code;
  return { value: country, label: country };
}).sort((a, b) => a.label.localeCompare(b.label));

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ data_error?: string }> }) {
  const user = await getUser();
  if (!user) redirect("/login");
  const { data_error: dataError } = await searchParams;

  const supabase = await createClient();
  const [{ data: profile }, { data: privacy }, communities, { data: deletion }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    supabase.from("profile_privacy").select("*").eq("user_id", user.id).maybeSingle(),
    getCommunities(),
    supabase.rpc("my_account_deletion"),
  ]);
  const scheduledFor = ((deletion ?? []) as { purge_after: string }[])[0]?.purge_after ?? null;

  async function requestDeletion(formData: FormData) {
    "use server";
    const supabase = await createClient();
    const { error } = await supabase.rpc("request_account_deletion", {
      p_reason: String(formData.get("reason") ?? "").slice(0, 500) || null,
    });
    if (error) redirect(`/account?data_error=${encodeURIComponent(error.message)}#your-data`);
    redirect("/account#your-data");
  }

  async function cancelDeletion() {
    "use server";
    const supabase = await createClient();
    await supabase.rpc("cancel_account_deletion");
    redirect("/account#your-data");
  }

  async function saveProfile(formData: FormData) {
    "use server";
    const supabase = await createClient();
    const me = await getUser();
    if (!me) return;

    // Numbers are saved with their country code (+2348031234567) so WhatsApp links reach the right person.
    const phone = phoneFromForm(formData, "phone");
    if (phone === null) failBack("/account", "Check your phone number: choose your country, then type the number.");
    const mode = String(formData.get("whatsapp_mode") ?? "none");
    // Only store a WhatsApp number the member has confirmed.
    const whatsapp = mode === "same" ? phone || null : mode === "other" ? phoneFromForm(formData, "whatsapp") : null;
    if (whatsapp === null && mode === "other") failBack("/account", "Check your WhatsApp number: choose its country, then type the number.");
    if (mode === "same" && !phone) failBack("/account", "Add your phone number, or choose a different WhatsApp number.");

    // A bio written before there was a limit can stay as it is, but not be changed to another long one.
    const bio = formText(formData.get("bio"));
    if (bio.length > LIMITS.bio) {
      const { data: saved } = await supabase.from("profiles").select("bio").eq("id", me.id).maybeSingle();
      if (formText(saved?.bio) !== bio) failBack("/account", `Your bio is ${bio.length} characters. Please keep it to ${LIMITS.bio}.`);
    }

    ensureSaved(await supabase
      .from("profiles")
      .update({
        first_name: String(formData.get("first_name") ?? "").trim(),
        last_name: String(formData.get("last_name") ?? "").trim(),
        phone: phone || null,
        whatsapp: whatsapp || null,
        date_of_birth: String(formData.get("date_of_birth") ?? "") || null,
        bio: bio || null,
        city: String(formData.get("city") ?? "").trim() || null,
        state: String(formData.get("state") ?? "").trim() || null,
        country: String(formData.get("country") ?? "").trim() || null,
        employment: String(formData.get("employment") ?? "") || null,
        profession: String(formData.get("profession") ?? "").trim() || null,
        employer: String(formData.get("employer") ?? "").trim() || null,
        linkedin_url: safeHttpUrl(String(formData.get("linkedin_url") ?? "")),
        website_url: safeHttpUrl(String(formData.get("website_url") ?? "")),
        onboarded_at: new Date().toISOString(),
      })
      .eq("id", me.id).select("id"), "/account", { expectRows: true });

    redirect("/account?saved=1");
  }

  async function savePrivacy(formData: FormData) {
    "use server";
    const supabase = await createClient();
    const me = await getUser();
    if (!me) return;

    ensureSaved(await supabase.from("profile_privacy").upsert({
      user_id: me.id,
      date_of_birth: String(formData.get("date_of_birth") ?? "set_members"),
      phone: String(formData.get("phone") ?? "set_members"),
      whatsapp: String(formData.get("whatsapp") ?? "set_members"),
      email: String(formData.get("email") ?? "admins"),
      employment: String(formData.get("employment") ?? "set_members"),
      business: String(formData.get("business") ?? "public"),
      location: String(formData.get("location") ?? "set_members"),
      hostel: String(formData.get("hostel") ?? "set_members"),
      house: String(formData.get("house") ?? "set_members"),
    }), "/account");

    redirect("/account?privacy=1");
  }

  // "My department only" means something only when one of my sets has departments set up.
  const deptSetIds = communities
    .filter((c) => c.status === "active" && c.departments_enabled)
    .map((c) => c.set_id);
  let hasDepartments = false;
  if (deptSetIds.length) {
    const { count } = await supabase
      .from("set_departments")
      .select("id", { count: "exact", head: true })
      .in("set_id", deptSetIds)
      .is("archived_at", null);
    hasDepartments = (count ?? 0) > 0;
  }
  // Keep the option for a field already set to it, so saving never changes it silently.
  const privacyOptions = (current: string | null | undefined) =>
    hasDepartments || current === "department" ? PRIVACY : PRIVACY.filter((o) => o.value !== "department");

  const communityLabel = `${communities.length} ${communities.length === 1 ? "Community" : "Communities"}`;

  return (
    <div>
      <FocusField />
      <PageHeader
        eyebrow="Global account"
        title="My account"
        description="Your account details, shared across every set you belong to. School-specific details are on each set profile."
      />

      <Card className="mb-6">
        <div className="space-y-6">
          <div>
            <h2 className="t-h3">Profile</h2>
            <p className="mt-1 text-sm text-[var(--color-muted)]">Manage your personal information and profile photo.</p>
          </div>

          <div id="profile-photo" className="scroll-mt-24">
          <ProfilePhotoUploader
            userId={user.id}
            name={profile?.display_name}
            currentUrl={profile?.avatar_url}
            displayName={profile?.display_name ?? "Your name"}
            email={user.email ?? ""}
            communityLabel={communityLabel}
          />
          </div>
        </div>
      </Card>

      <Card className="mb-6">
        <SectionHeader title="About you" hint="Shared with the sets you belong to, subject to your privacy settings" />
        <form action={saveProfile} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="First name" name="first_name" required maxLength={60} defaultValue={profile?.first_name ?? ""} />
            <Field label="Last name" name="last_name" required maxLength={60} defaultValue={profile?.last_name ?? ""} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <PhoneWhatsappFields
              phone={profile?.phone ?? ""}
              whatsapp={profile?.whatsapp ?? ""}
              defaultCountry={isoFromCountryName(profile?.country) ?? "NG"}
              initialMode={!profile?.whatsapp ? "none" : profile?.phone === profile.whatsapp ? "same" : "other"}
            />
            <Field label="Date of birth" name="date_of_birth" type="date" defaultValue={profile?.date_of_birth ?? ""} hint="Classmates only see the day and month." />
          </div>
          <TextArea label="Bio" name="bio" rows={4} maxLength={LIMITS.bio} defaultValue={profile?.bio ?? ""} placeholder="A couple of lines about you today" hint="Your name is already at the top of your profile, so start with what you do." />
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="City" name="city" defaultValue={profile?.city ?? ""} />
            <Field label="State" name="state" defaultValue={profile?.state ?? ""} />
            <Select label="Country" name="country" options={COUNTRIES} defaultValue={profile?.country ?? "Nigeria"} placeholder="Choose…" />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Select label="Employment" name="employment" options={EMPLOYMENT} defaultValue={profile?.employment ?? ""} placeholder="Choose…" />
            <Field label="Profession" name="profession" defaultValue={profile?.profession ?? ""} placeholder="Software engineer" />
            <Field label="Organisation" name="employer" defaultValue={profile?.employer ?? ""} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="LinkedIn URL" name="linkedin_url" type="url" defaultValue={profile?.linkedin_url ?? ""} placeholder="https://www.linkedin.com/in/your-name" hint="Paste the link to your LinkedIn profile." />
            <Field label="Website URL" name="website_url" type="url" defaultValue={profile?.website_url ?? ""} placeholder="https://" />
          </div>
          <SubmitButton className="btn btn-primary" pendingLabel="Saving…">Save profile</SubmitButton>
        </form>
      </Card>

      <span id="privacy" className="block scroll-mt-24" aria-hidden="true" />
      <Card>
        <SectionHeader
          title="Privacy"
          hint="Decide who sees each field. Student ID numbers are never public, whatever you choose."
        />
        <form action={savePrivacy} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Select label="Birthday (day & month only)" name="date_of_birth" id="privacy-date_of_birth" options={privacyOptions(privacy?.date_of_birth)} defaultValue={privacy?.date_of_birth ?? "set_members"} />
            <Select label="Phone number" name="phone" id="privacy-phone" options={privacyOptions(privacy?.phone)} defaultValue={privacy?.phone ?? "set_members"} />
            <Select label="WhatsApp “Message” button" name="whatsapp" id="privacy-whatsapp" options={privacyOptions(privacy?.whatsapp)} defaultValue={privacy?.whatsapp ?? "set_members"} />
            <Select label="Email address" name="email" id="privacy-email" options={privacyOptions(privacy?.email)} defaultValue={privacy?.email ?? "admins"} />
            <Select label="Employment" name="employment" id="privacy-employment" options={privacyOptions(privacy?.employment)} defaultValue={privacy?.employment ?? "set_members"} />
            <Select label="Business" name="business" id="privacy-business" options={privacyOptions(privacy?.business)} defaultValue={privacy?.business ?? "public"} />
            <Select label="Location" name="location" id="privacy-location" options={privacyOptions(privacy?.location)} defaultValue={privacy?.location ?? "set_members"} />
            <Select label="Hostel" name="hostel" id="privacy-hostel" options={privacyOptions(privacy?.hostel)} defaultValue={privacy?.hostel ?? "set_members"} />
            <Select label="House" name="house" id="privacy-house" options={privacyOptions(privacy?.house)} defaultValue={privacy?.house ?? "set_members"} />
          </div>
          <SubmitButton className="btn btn-primary" pendingLabel="Saving…">Save privacy settings</SubmitButton>
          <p className="flex items-center gap-2 text-xs text-[var(--color-subtle)]">
            <IconLock size={13} /> These settings apply everywhere — in every set you belong to.
          </p>
        </form>
      </Card>

      <YourData
        scheduledFor={scheduledFor}
        error={dataError ? dataError.slice(0, 300) : null}
        requestDeletion={requestDeletion}
        cancelDeletion={cancelDeletion}
      />
    </div>
  );
}
