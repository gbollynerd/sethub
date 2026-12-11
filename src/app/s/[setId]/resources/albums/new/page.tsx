import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { can, getWorkspace } from "@/lib/workspace";
import { Card, PageHeader } from "@/components/ui";
import { Field, Select, SubmitButton, TextArea, Toggle } from "@/components/forms";
import { formatDate } from "@/lib/format";

export const metadata = { title: "New album" };
export const dynamic = "force-dynamic";

const KINDS = [
  { value: "general", label: "General" },
  { value: "event", label: "Event" },
  { value: "reunion", label: "Reunion" },
  { value: "graduation", label: "Graduation" },
  { value: "school_visit", label: "School visit" },
  { value: "throwback", label: "School days" },
];

export default async function NewAlbumPage({
  params,
  searchParams,
}: {
  params: Promise<{ setId: string }>;
  searchParams: Promise<{ event?: string }>;
}) {
  const { setId } = await params;
  const sp = await searchParams;
  const ws = await getWorkspace(setId);
  if (!can(ws, "albums.manage")) redirect(`/s/${setId}/resources/albums`);
  const supabase = await createClient();

  // Events that have started, newest first: photos are usually from these.
  const { data: events } = await supabase
    .from("events")
    .select("id, title, starts_at")
    .eq("set_id", setId)
    .lte("starts_at", new Date(Date.now() + 864e5).toISOString())
    .order("starts_at", { ascending: false })
    .limit(100);

  async function createAlbum(formData: FormData) {
    "use server";
    const workspace = await getWorkspace(setId);
    if (!can(workspace, "albums.manage")) redirect(`/s/${setId}/resources/albums`);
    const supabase = await createClient();
    const title = String(formData.get("title") ?? "").trim().slice(0, 120);
    if (!title) redirect(`/s/${setId}/resources/albums/new`);
    const eventId = String(formData.get("event_id") ?? "") || null;
    const kind = String(formData.get("kind") ?? "general");
    const { data, error } = await supabase
      .from("albums")
      .insert({
        set_id: setId,
        title,
        description: String(formData.get("description") ?? "").trim().slice(0, 1000) || null,
        event_id: eventId,
        kind: KINDS.some((k) => k.value === kind) ? kind : "general",
        taken_on: String(formData.get("taken_on") ?? "") || null,
        allow_uploads: Boolean(formData.get("allow_uploads")),
        created_by: workspace.userId,
      })
      .select("id")
      .single();
    if (error || !data) redirect(`/s/${setId}/resources/albums?error=1`);
    redirect(`/s/${setId}/resources/albums/${data.id}`);
  }

  return (
    <div className="mx-auto max-w-[76rem]">
      <Link href={`/s/${setId}/resources/albums`} className="btn btn-quiet btn-sm mb-4">← All albums</Link>
      <PageHeader eyebrow={ws.set.name} title="New album" description="Create the album, then add photos to it." />
      <Card className="max-w-2xl">
        <form action={createAlbum} className="space-y-4">
          <Field label="Title" name="title" required maxLength={120} placeholder="Reunion 2026" />
          <TextArea label="Description" name="description" rows={3} />
          <Select
            label="Event"
            name="event_id"
            placeholder="Not linked to an event"
            defaultValue={sp.event ?? ""}
            options={(events ?? []).map((e) => ({ value: e.id as string, label: `${e.title} · ${formatDate(e.starts_at as string)}` }))}
            hint="Photos in an album linked to an event also show on that event's page."
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Select label="Type" name="kind" options={KINDS} defaultValue={sp.event ? "event" : "general"} />
            <Field label="Date taken" name="taken_on" type="date" />
          </div>
          <Toggle label="Let all members add photos" name="allow_uploads" defaultChecked />
          <SubmitButton pendingLabel="Creating…">Create album</SubmitButton>
        </form>
      </Card>
    </div>
  );
}
