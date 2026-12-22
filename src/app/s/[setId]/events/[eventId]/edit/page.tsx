import { LIMITS } from "@/lib/text-limits";
import { safeHttpUrl } from "@/lib/validate";
import { eventCoverFromForm } from "@/lib/event-cover";
import { EventCoverPicker } from "@/components/events/event-cover-picker";
import { FormErrorBanner } from "@/components/form-error-banner";
import { Suspense } from "react";
import { ensureSaved } from "@/lib/form-errors";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { isoToWallTime, wallTimeToIso } from "@/lib/datetime";
import { createClient } from "@/lib/supabase/server";
import { can, getWorkspace } from "@/lib/workspace";
import { Card } from "@/components/ui";
import { Field, Select, SubmitButton, TextArea, Toggle } from "@/components/forms";
import { DeleteEventButton } from "@/components/events/delete-event-button";
import { slugify } from "@/lib/slug";

export const metadata = { title: "Edit event" };
export const dynamic = "force-dynamic";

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

// datetime-local inputs need "YYYY-MM-DDTHH:mm" in the viewer's local time,
// not the UTC ISO string Postgres hands back — otherwise the field shows the
// wrong time (or nothing) when the form loads with existing values.
function toLocalInput(iso: string | null) {
  return isoToWallTime(iso);
}

export default async function EditEventPage({
  params,
}: {
  params: Promise<{ setId: string; eventId: string }>;
}) {
  const { setId, eventId } = await params;
  const ws = await getWorkspace(setId);
  const supabase = await createClient();

  const { data: event } = await supabase
    .from("events")
    .select(
      "id, title, description, category, cover_style, cover_url, cover_position, starts_at, ends_at, all_day, location_name, address, city, is_virtual, meeting_url, capacity, ticket_amount, requires_rsvp, department_id",
    )
    .eq("id", eventId)
    .eq("set_id", setId)
    .maybeSingle();

  if (!event) notFound();
  if (!can(ws, "events.manage", event.department_id as string | null)) redirect(`/s/${setId}/events/${eventId}`);

  async function updateEvent(formData: FormData) {
    "use server";
    const supabase = await createClient();
    const workspace = await getWorkspace(setId);

    const { data: existing } = await supabase
      .from("events")
      .select("id, department_id")
      .eq("id", eventId)
      .eq("set_id", setId)
      .maybeSingle();
    if (!existing) redirect(`/s/${setId}/events`);
    if (!can(workspace, "events.manage", existing.department_id as string | null)) {
      redirect(`/s/${setId}/events/${eventId}`);
    }

    const title = String(formData.get("title") ?? "").trim();
    const startsAt = String(formData.get("starts_at") ?? "");
    if (!title || !startsAt) return;

    const isVirtual = Boolean(formData.get("is_virtual"));

    ensureSaved(await supabase
      .from("events")
      .update({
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
      })
      .eq("id", eventId)
      .eq("set_id", setId).select("id"), `/s/${setId}/events/${eventId}/edit`, { expectRows: true });

    redirect(`/s/${setId}/events/${eventId}`);
  }

  return (
    <div className="mx-auto max-w-2xl">
      <Link href={`/s/${setId}/events/${eventId}`} className="btn btn-quiet btn-sm mb-4">← Back to event</Link>
      <h1 className="t-h1">Edit event</h1>
      <p className="t-lead mb-7 mt-2">Changes apply immediately and show up on the calendar right away.</p>

      <Suspense fallback={null}><div className="mt-6"><FormErrorBanner /></div></Suspense>
      <Card>
        <form action={updateEvent} className="space-y-4">
          <EventCoverPicker
            setId={setId}
            eventId={eventId}
            initialStyle={(event.cover_style as string | null) ?? null}
            initialUrl={(event.cover_url as string | null) ?? null}
            initialPosition={event.cover_position}
          />
          <Field label="Event title" name="title" required defaultValue={event.title} placeholder="AGM 2026" />
          <TextArea
            label="Description" name="description" rows={4} maxLength={LIMITS.long}
            defaultValue={event.description ?? ""}
            placeholder="Agenda, dress code, what to bring…"
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <Select label="Category" name="category" options={CATEGORIES} defaultValue={event.category} />
            {ws.departments.length ? (
              <Select
                label="Scope" name="department_id"
                options={ws.departments.map((d) => ({ value: d.id, label: d.name }))}
                defaultValue={event.department_id ?? ""}
                placeholder="Whole set"
                hint="Choose a department to keep it inside that community."
              />
            ) : null}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Starts (WAT)" name="starts_at" type="datetime-local" required defaultValue={toLocalInput(event.starts_at)} />
            <Field label="Ends (WAT)" name="ends_at" type="datetime-local" defaultValue={toLocalInput(event.ends_at)} />
          </div>

          <Toggle label="All day" name="all_day" defaultChecked={event.all_day} hint="Only the date is shown, not the times above." />

          <Toggle label="This is an online event" name="is_virtual" defaultChecked={event.is_virtual} hint="Adds a join link instead of an address." />

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Venue name" name="location_name" defaultValue={event.location_name ?? ""} placeholder="Sheraton Hotel, Ikeja" />
            <Field label="City" name="city" defaultValue={event.city ?? ""} placeholder="Lagos" />
          </div>
          <Field label="Address" name="address" defaultValue={event.address ?? ""} placeholder="Street address" />
          <Field label="Meeting link (online events)" name="meeting_url" type="url" defaultValue={event.meeting_url ?? ""} placeholder="https://meet.google.com/…" />

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Capacity" name="capacity" type="number" min={1} defaultValue={event.capacity ?? undefined} placeholder="Unlimited" />
            <Field
              label={`Contribution (${ws.set.currency})`} name="ticket_amount" type="number" min={0} step="0.01"
              defaultValue={event.ticket_amount ?? 0} hint="Leave at zero if the event is free."
            />
          </div>

          <Toggle label="Ask members to RSVP" name="requires_rsvp" defaultChecked={event.requires_rsvp} />

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-line)] pt-4">
            <DeleteEventButton setId={setId} eventId={eventId} />
            <SubmitButton className="btn btn-primary" pendingLabel="Saving…">Save changes</SubmitButton>
          </div>
        </form>
      </Card>
    </div>
  );
}
