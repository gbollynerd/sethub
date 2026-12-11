import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getWorkspace } from "@/lib/workspace";
import { Card, PageHeader, SectionHeader } from "@/components/ui";
import Link from "next/link";
import { Alert, Field, Select, SubmitButton, TextArea, Toggle } from "@/components/forms";
import { IconLock } from "@/components/icons";
import { ProfilePageSettings } from "@/components/profile/profile-page-settings";
import { signAlbumPaths } from "@/lib/album-photos";
import { occasionFor } from "@/lib/card-designs";
import { first } from "@/lib/rows";
import { formatDate } from "@/lib/format";
import type { Featured, ProfileLayout } from "@/lib/profile-page";

export const metadata = { title: "My set profile" };
export const dynamic = "force-dynamic";

export default async function SetProfilePage({
  params,
  searchParams,
}: {
  params: Promise<{ setId: string }>;
  searchParams: Promise<{ saved?: string }>;
}) {
  const { setId } = await params;
  const { saved } = await searchParams;
  const ws = await getWorkspace(setId);
  const supabase = await createClient();

  const [{ data: membership }, { data: houses }, { data: hostels }, { data: ids }] = await Promise.all([
    supabase
      .from("set_memberships")
      .select("id, nickname, school_name_used, student_id_visible, admission_year, graduation_year, class_arm, course, house_id, hostel_id, hostel_room, was_prefect, prefect_position, prefect_year, clubs, fun_fact, department_id, card_wall, pinned_card_id, profile_layout, featured")
      .eq("id", ws.membershipId)
      .maybeSingle(),
    ws.set.institution.has_houses
      ? supabase.from("institution_houses").select("id, name").eq("institution_id", ws.set.institution.id).order("sort_order")
      : Promise.resolve({ data: [] as Array<{ id: string; name: string }> }),
    ws.set.institution.has_hostels
      ? supabase.from("institution_hostels").select("id, name").eq("institution_id", ws.set.institution.id).order("sort_order")
      : Promise.resolve({ data: [] as Array<{ id: string; name: string }> }),
    supabase.rpc("member_student_ids", { p_set: setId }),
  ]);
  // For "Your profile page": cover, received cards, things to feature.
  const [{ data: me }, { data: received }, { data: myBusinesses }, { data: setProjects }, { data: media }] = await Promise.all([
    supabase.from("profiles").select("cover_style, cover_url").eq("id", ws.userId).maybeSingle(),
    supabase
      .from("greeting_cards")
      .select("id, occasion, created_at, set_memberships!greeting_cards_sender_membership_id_fkey ( profiles!set_memberships_user_id_fkey ( display_name ) )")
      .eq("recipient_membership_id", ws.membershipId)
      .order("created_at", { ascending: false })
      .limit(60),
    supabase.from("businesses").select("id, name").eq("owner_id", ws.userId).eq("is_published", true),
    supabase.from("projects").select("id, title").eq("institution_id", ws.set.institution.id).order("created_at", { ascending: false }).limit(50),
    supabase
      .from("album_media")
      .select("id, storage_path, albums!inner ( set_id )")
      .eq("albums.set_id", setId)
      .order("created_at", { ascending: false })
      .limit(24),
  ]);
  const photoUrls = await signAlbumPaths(supabase, (media ?? []).map((m) => m.storage_path as string));
  const cardOptions = (received ?? []).map((c) => {
    const sender = first(first(c.set_memberships as unknown as { profiles: unknown })?.profiles as { display_name: string | null }) as { display_name: string | null } | null;
    return { id: c.id as string, label: `${occasionFor(c.occasion as string).label} from ${sender?.display_name ?? "a classmate"} · ${formatDate(c.created_at as string)}` };
  });

  const myStudentId =
    ((ids ?? []) as Array<{ membership_id: string; student_id: string }>).find((r) => r.membership_id === ws.membershipId)
      ?.student_id ?? "";

  async function save(formData: FormData) {
    "use server";
    const supabase = await createClient();
    const workspace = await getWorkspace(setId);

    await supabase
      .from("set_memberships")
      .update({
        nickname: String(formData.get("nickname") ?? "").trim() || null,
        school_name_used: String(formData.get("school_name_used") ?? "").trim() || null,
        student_id: String(formData.get("student_id") ?? "").trim().slice(0, 40) || null,
        student_id_visible: Boolean(formData.get("student_id_visible")),
        admission_year: Number(formData.get("admission_year")) || null,
        graduation_year: Number(formData.get("graduation_year")) || null,
        class_arm: String(formData.get("class_arm") ?? "").trim() || null,
        course: String(formData.get("course") ?? "").trim() || null,
        house_id: String(formData.get("house_id") ?? "") || null,
        hostel_id: String(formData.get("hostel_id") ?? "") || null,
        hostel_room: String(formData.get("hostel_room") ?? "").trim() || null,
        was_prefect: Boolean(formData.get("was_prefect")),
        prefect_position: String(formData.get("prefect_position") ?? "").trim() || null,
        prefect_year: Number(formData.get("prefect_year")) || null,
        clubs: String(formData.get("clubs") ?? "")
          .split(",")
          .map((c) => c.trim())
          .filter(Boolean),
        fun_fact: String(formData.get("fun_fact") ?? "").trim() || null,
      })
      .eq("id", workspace.membershipId);

    redirect(`/s/${setId}/settings/profile?saved=1`);
  }

  return (
    <div className="mx-auto max-w-[76rem]">
      <PageHeader
        eyebrow={`${ws.set.institution.name} · ${ws.set.name}`}
        title="My profile in this set"
        description="These details are only visible in this set. Your other sets cannot see them."
        action={
          <>
            <Link href={`/s/${setId}/people/${ws.membershipId}`} className="btn btn-ghost btn-sm">View my profile</Link>
            <Link href={`/account?from=${encodeURIComponent(`/s/${setId}/settings`)}`} className="btn btn-quiet btn-sm">Photo, birthday & WhatsApp</Link>
          </>
        }
      />
      <Link href={`/s/${setId}/settings`} className="btn btn-quiet btn-sm -mt-3 mb-4">← All settings</Link>
      {saved ? (
        <div className="mb-4"><Alert tone="success">Saved. Classmates will see the update on your profile.</Alert></div>
      ) : null}

      <Card className="mb-6">
        <SectionHeader title="Your profile page" hint="Cover, cards, sections and what to feature" />
        <ProfilePageSettings
          membershipId={ws.membershipId}
          userId={ws.userId}
          profileHref={`/s/${setId}/people/${ws.membershipId}`}
          initial={{
            coverStyle: (me?.cover_style as string | null) ?? null,
            coverUrl: (me?.cover_url as string | null) ?? null,
            cardWall: membership?.card_wall === "me" ? "me" : "everyone",
            pinnedCardId: (membership?.pinned_card_id as string | null) ?? null,
            layout: (membership?.profile_layout ?? {}) as ProfileLayout,
            featured: (membership?.featured ?? null) as Featured | null,
          }}
          cards={cardOptions}
          businesses={(myBusinesses ?? []).map((b) => ({ id: b.id as string, label: b.name as string }))}
          projects={(setProjects ?? []).map((p) => ({ id: p.id as string, label: p.title as string }))}
          photos={(media ?? [])
            .filter((m) => photoUrls.has(m.storage_path as string))
            .map((m) => ({ id: m.id as string, url: photoUrls.get(m.storage_path as string)! }))}
        />
      </Card>

      <Card>
        <SectionHeader title="Who you were here" />
        <form action={save} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="School nickname" name="nickname" defaultValue={membership?.nickname ?? ""} placeholder="What were you called?" />
            <Field label="Name you were known by" name="school_name_used" defaultValue={membership?.school_name_used ?? ""} placeholder="If it differs from your name today" />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Admission year" name="admission_year" type="number" min={1950} max={2100} defaultValue={membership?.admission_year ?? ""} />
            <Field label="Graduation year" name="graduation_year" type="number" min={1950} max={2100} defaultValue={membership?.graduation_year ?? ws.set.graduation_year} />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {ws.set.institution.has_departments ? (
              <Field label="Course / programme" name="course" defaultValue={membership?.course ?? ""} placeholder="B.Sc. Computer Science" />
            ) : (
              <Field label="Class / arm" name="class_arm" defaultValue={membership?.class_arm ?? ""} placeholder="SS3 Science A" />
            )}
            <Field
              label="Student ID" name="student_id" defaultValue={myStudentId} maxLength={40}
              hint="Administrators can always see this."
            />
          </div>
          <div className="rounded-[var(--radius-md)] border border-[var(--color-line)] p-4">
            <Toggle
              label="Show my student ID to members of this set"
              name="student_id_visible"
              defaultChecked={membership?.student_id_visible ?? false}
            />
            <p className="mt-1.5 text-xs text-[var(--color-muted)]">
              When this is on, members can see your student ID on your profile and find you by searching for it.
            </p>
          </div>

          {houses?.length ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <Select
                label="House" name="house_id" placeholder="Choose your house"
                defaultValue={membership?.house_id ?? ""}
                options={houses.map((h) => ({ value: h.id, label: h.name }))}
              />
              {hostels?.length ? (
                <Select
                  label="Hostel" name="hostel_id" placeholder="Choose your hostel"
                  defaultValue={membership?.hostel_id ?? ""}
                  options={hostels.map((h) => ({ value: h.id, label: h.name }))}
                />
              ) : null}
            </div>
          ) : hostels?.length ? (
            <Select
              label="Hostel / hall" name="hostel_id" placeholder="Choose your hall"
              defaultValue={membership?.hostel_id ?? ""}
              options={hostels.map((h) => ({ value: h.id, label: h.name }))}
            />
          ) : null}

          {hostels?.length ? (
            <Field label="Room" name="hostel_room" defaultValue={membership?.hostel_room ?? ""} placeholder="Room 14, bunk 3" />
          ) : null}

          {ws.set.institution.has_prefects ? (
            <div className="rounded-[var(--radius-md)] border border-[var(--color-line)] p-4">
              <Toggle label="I held a prefect position" name="was_prefect" defaultChecked={membership?.was_prefect} />
              <div className="mt-3 grid gap-4 sm:grid-cols-2">
                <Field label="Position" name="prefect_position" defaultValue={membership?.prefect_position ?? ""} placeholder="Senior Prefect" />
                <Field label="Year" name="prefect_year" type="number" min={1950} max={2100} defaultValue={membership?.prefect_year ?? ""} />
              </div>
            </div>
          ) : null}

          <Field
            label="Clubs & societies" name="clubs"
            defaultValue={(membership?.clubs ?? []).join(", ")}
            placeholder="Press Club, JETS, Choir"
            hint="Separate them with commas."
          />

          <TextArea
            label="One thing about you back then" name="fun_fact" rows={2}
            defaultValue={membership?.fun_fact ?? ""}
            placeholder="Captained the football team, never once won a match"
          />

          <SubmitButton className="btn btn-primary" pendingLabel="Saving…">Save my set profile</SubmitButton>

          <p className="flex items-center gap-2 text-xs text-[var(--color-subtle)]">
            <IconLock size={13} />
            Student identification numbers are never displayed publicly, in any set.
          </p>
        </form>
      </Card>
    </div>
  );
}
