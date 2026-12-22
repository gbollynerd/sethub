import { LIMITS } from "@/lib/text-limits";
import { safeHttpUrl } from "@/lib/validate";
import { FormErrorBanner } from "@/components/form-error-banner";
import { Suspense } from "react";
import { failBack, friendlyDbError } from "@/lib/form-errors";
import { eventCoverFromForm } from "@/lib/event-cover";
import { EventCoverPicker } from "@/components/events/event-cover-picker";
import Link from "next/link";
import { redirect } from "next/navigation";
import { isoToWallTime, wallTimeToIso } from "@/lib/datetime";
import { createClient } from "@/lib/supabase/server";
import { can, getWorkspace } from "@/lib/workspace";
import { Card } from "@/components/ui";
import { Field, Select, SubmitButton, TextArea, Toggle } from "@/components/forms";
import { slugify } from "@/lib/slug";

export const metadata = { title: "Create an event" };

const CATEGORIES = [
  { value: "general", label: "General" },
  { value: "agm", label: "Annual general meeting" },
  { value: "reunion", label: "Reunion" },
  { value: "meeting", label: "Committee meeting" },
  { value: "dinner", label: "Dinner" },
  { value: "fundraiser", label: "Fundraiser" },
  { value: "school_visit", label: "School visit" },
  { value: "trivia", label: "Trivia night" },
  { value: "sports", label: "Sports" },
  { value: "memorial", label: "Memorial" },
  { value: "webinar", label: "Webinar" },
];

export default async function NewEventPage({
  params,
  searchParams,
}: {
  params: Promise<{ setId: string }>;
  searchParams: Promise<{ department?: string }>;
}) {
  const { setId } = await params;
  const sp = await searchParams;
  const ws = await getWorkspace(setId);

  if (!can(ws, "events.create", sp.department ?? null)) redirect(`/s/${setId}/events`);

  async function createEvent(formData: FormData) {
    "use server";
    const supabase = await createClient();
    const workspace = await getWorkspace(setId);

    const title = String(formData.get("title") ?? "").trim();
    const startsAt = String(formData.get("starts_at") ?? "");
    if (!title || !startsAt) return;

    const isVirtual = Boolean(formData.get("is_virtual"));

    const { data, error } = await supabase
      .from("events")
      .insert({
        set_id: setId,
        department_id: String(formData.get("department_id") ?? "") || null,
        title,
        slug: slugify(title),
        description: String(formData.get("description") ?? "").trim() || null,
        category: String(formData.get("category") ?? "general"),
        starts_at: wallTimeToIso(startsAt) ?? new Date(startsAt).toISOString(),
        ends_at: wallTimeToIso(formData.get("ends_at")),
        all_day: Boolean(formData.get("all_day")),
        location_name: String(formData.get("location_name") ?? "").trim() || null,
        address: String(formData.get("address") ?? "").trim() || null,
        city: String(formData.get("city") ?? "").trim() || null,
        is_virtual: isVirtual,
        meeting_url: isVirtual ? safeHttpUrl(String(formData.get("meeting_url") ?? "")) : null,
        capacity: Number(formData.get("capacity")) || null,
        ticket_amount: Number(formData.get("ticket_amount")) || 0,
        requires_rsvp: Boolean(formData.get("requires_rsvp")),
        ...eventCoverFromForm(formData),
        created_by: workspace.userId,
      })
      .select("id")
      .single();

    if (error || !data) failBack(`/s/${setId}/events/new`, error ? friendlyDbError(error) : "That didn't save. Please try again.");
    redirect(`/s/${setId}/events/${data.id}`);
  }

  return (
    <div className="mx-auto max-w-2xl">
      <Link href={`/s/${setId}/events`} className="btn btn-quiet btn-sm mb-4">← Back to events</Link>
      <h1 className="t-h1">Create an event</h1>
      <p className="t-lead mb-7 mt-2">
        It lands on the set&apos;s unified calendar straight away, and goes out to any connected
        WhatsApp group or mailing list.
      </p>

      <Suspense fallback={null}><div className="mt-6"><FormErrorBanner /></div></Suspense>
      <Card>
        <form action={createEvent} className="space-y-4">
          <EventCoverPicker setId={setId} initialStyle={null} initialUrl={null} />
          <Field label="Event title" name="title" required placeholder="AGM 2026" />
          <TextArea label="Description" name="description" rows={4} maxLength={LIMITS.long} placeholder="Agenda, dress code, what to bring…" />

          <div className="grid gap-4 sm:grid-cols-2">
            <Select label="Category" name="category" options={CATEGORIES} defaultValue="general" />
            {ws.departments.length ? (
              <Select
                label="Scope" name="department_id"
                options={ws.departments.map((d) => ({ value: d.id, label: d.name }))}
                defaultValue={sp.department ?? ""}
                placeholder="Whole set"
                hint="Choose a department to keep it inside that community."
              />
            ) : null}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Starts (WAT)" name="starts_at" type="datetime-local" required />
            <Field label="Ends (WAT)" name="ends_at" type="datetime-local" />
          </div>

          <Toggle label="All day" name="all_day" hint="Only the date is shown, not the times above." />

          <Toggle label="This is an online event" name="is_virtual" hint="Adds a join link instead of an address." />

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Venue name" name="location_name" placeholder="Sheraton Hotel, Ikeja" />
            <Field label="City" name="city" placeholder="Lagos" />
          </div>
          <Field label="Address" name="address" placeholder="Street address" />
          <Field label="Meeting link (online events)" name="meeting_url" type="url" placeholder="https://meet.google.com/…" />

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Capacity" name="capacity" type="number" min={1} placeholder="Unlimited" />
            <Field
              label={`Contribution (${ws.set.currency})`} name="ticket_amount" type="number" min={0} step="0.01"
              placeholder="0" hint="Leave at zero if the event is free."
            />
          </div>

          <Toggle label="Ask members to RSVP" name="requires_rsvp" defaultChecked />

          <SubmitButton pendingLabel="Creating…">Create event</SubmitButton>
        </form>
      </Card>
    </div>
  );
}
