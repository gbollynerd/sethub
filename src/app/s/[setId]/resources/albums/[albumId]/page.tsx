import Link from "next/link";
import { ensureSaved } from "@/lib/form-errors";
import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { can, getWorkspace } from "@/lib/workspace";
import { Badge, EmptyState, PageHeader } from "@/components/ui";
import { ConfirmSubmit, Field, Select, SubmitButton, TextArea, Toggle } from "@/components/forms";
import { AlbumUploader } from "@/components/resources/album-uploader";
import { PhotoGrid } from "@/components/resources/photo-grid";
import { IconCalendar } from "@/components/icons";
import { signAlbumPaths } from "@/lib/album-photos";
import { formatDate } from "@/lib/format";
import { first } from "@/lib/rows";
import { visibleTo } from "@/lib/resource-status";

export const metadata = { title: "Album" };
export const dynamic = "force-dynamic";

export default async function AlbumPage({
  params,
  searchParams,
}: {
  params: Promise<{ setId: string; albumId: string }>;
  searchParams: Promise<{ edit?: string }>;
}) {
  const { setId, albumId } = await params;
  const sp = await searchParams;
  const ws = await getWorkspace(setId);
  const supabase = await createClient();

  const { data: album } = await supabase
    .from("albums")
    .select("id, title, description, kind, taken_on, event_id, allow_uploads, allow_download, created_by, media_count, created_at, events ( id, title, starts_at )")
    .eq("id", albumId)
    .eq("set_id", setId)
    .maybeSingle();
  if (!album) notFound();

  const canManage = can(ws, "albums.manage") || album.created_by === ws.userId;
  const canUpload = canManage || album.allow_uploads;

  const [{ data: media }, { data: events }] = await Promise.all([
    supabase
      .from("album_media")
      .select("id, storage_path, file_name, uploaded_by, created_at, status")
      .eq("album_id", albumId)
      // Shared photos, plus mine that are waiting; approvers review the rest on the review page.
      .or(visibleTo(ws.userId))
      .order("sort_order")
      .order("created_at")
      .limit(500),
    canManage
      ? supabase.from("events").select("id, title, starts_at").eq("set_id", setId).order("starts_at", { ascending: false }).limit(100)
      : Promise.resolve({ data: [] as Array<{ id: string; title: string; starts_at: string }> }),
  ]);

  const urls = await signAlbumPaths(supabase, (media ?? []).map((m) => m.storage_path as string));
  const photos = (media ?? [])
    .filter((m) => urls.has(m.storage_path as string))
    .map((m) => ({
      id: m.id as string,
      url: urls.get(m.storage_path as string)!,
      path: m.storage_path as string,
      name: m.file_name as string | null,
      canDelete: canManage || m.uploaded_by === ws.userId,
      status: m.status as "pending" | "approved" | "rejected",
    }));
  const canApprove = can(ws, "albums.manage") || album.created_by === ws.userId;
  const { count: waitingCount } = canApprove
    ? await supabase.from("album_media").select("id", { count: "exact", head: true }).eq("album_id", albumId).eq("status", "pending")
    : { count: 0 };
  const event = first(album.events) as { id: string; title: string; starts_at: string } | null;

  async function saveAlbum(formData: FormData) {
    "use server";
    const supabase = await createClient();
    const title = String(formData.get("title") ?? "").trim().slice(0, 120);
    if (!title) return;
    ensureSaved(await supabase
      .from("albums")
      .update({
        title,
        description: String(formData.get("description") ?? "").trim().slice(0, 1000) || null,
        event_id: String(formData.get("event_id") ?? "") || null,
        taken_on: String(formData.get("taken_on") ?? "") || null,
        allow_uploads: Boolean(formData.get("allow_uploads")),
      })
      .eq("id", albumId)
      .eq("set_id", setId).select("id"), `/s/${setId}/resources/albums/${albumId}`, { expectRows: true });
    revalidatePath(`/s/${setId}/resources/albums/${albumId}`);
    redirect(`/s/${setId}/resources/albums/${albumId}`);
  }

  async function deleteAlbum() {
    "use server";
    const supabase = await createClient();
    const { data: files } = await supabase.from("album_media").select("storage_path").eq("album_id", albumId);
    const { error } = await supabase.from("albums").delete().eq("id", albumId).eq("set_id", setId);
    if (!error && files?.length) {
      await supabase.storage.from("albums").remove(files.map((f) => f.storage_path as string));
    }
    redirect(`/s/${setId}/resources/albums`);
  }

  const editing = canManage && sp.edit === "1";

  return (
    <div className="mx-auto max-w-[76rem]">
      <Link href={`/s/${setId}/resources/albums`} className="btn btn-quiet btn-sm mb-4">← All albums</Link>
      <PageHeader
        eyebrow={ws.set.name}
        title={album.title}
        description={album.description ?? undefined}
        action={
          <div className="flex flex-wrap items-center gap-2">
            {canUpload ? <AlbumUploader setId={setId} albumId={albumId} /> : null}
            {canManage && !editing ? (
              <Link href={`?edit=1`} className="btn btn-ghost btn-sm">Edit album</Link>
            ) : null}
          </div>
        }
      />

      <div className="mb-5 flex flex-wrap items-center gap-2 text-sm text-[var(--color-muted)]">
        <Badge>{photos.length} {photos.length === 1 ? "photo" : "photos"}</Badge>
        {album.taken_on ? <span>Taken {formatDate(album.taken_on as string)}</span> : null}
        {event ? (
          <Link href={`/s/${setId}/events/${event.id}`} className="chip transition hover:border-[var(--color-ink)]">
            <IconCalendar size={13} /> {event.title}
          </Link>
        ) : null}
      </div>

      {editing ? (
        <div className="card mb-6 max-w-2xl p-5 sm:p-6">
          <form action={saveAlbum} className="space-y-4">
            <Field label="Title" name="title" required maxLength={120} defaultValue={album.title as string} />
            <TextArea label="Description" name="description" rows={3} defaultValue={(album.description as string) ?? ""} />
            <Select
              label="Event"
              name="event_id"
              placeholder="Not linked to an event"
              defaultValue={(album.event_id as string) ?? ""}
              options={(events ?? []).map((e) => ({ value: e.id as string, label: `${e.title} · ${formatDate(e.starts_at as string)}` }))}
              hint="Photos in an album linked to an event also show on that event's page."
            />
            <Field label="Date taken" name="taken_on" type="date" defaultValue={(album.taken_on as string) ?? ""} />
            <Toggle label="Let all members add photos" name="allow_uploads" defaultChecked={album.allow_uploads as boolean} />
            <div className="flex flex-wrap items-center gap-2">
              <SubmitButton pendingLabel="Saving…">Save album</SubmitButton>
              <Link href="?" className="btn btn-ghost">Cancel</Link>
            </div>
          </form>
          <div className="mt-6 border-t border-[var(--color-line)] pt-4">
            <ConfirmSubmit
              action={deleteAlbum}
              fields={{}}
              label="Delete album"
              tone="critical"
              confirm="Delete this album and all its photos? This can't be undone."
            />
          </div>
        </div>
      ) : null}

      {canApprove && waitingCount ? (
        <Link href={`/s/${setId}/resources/review`} className="mb-4 flex items-center justify-between gap-3 rounded-[var(--radius-md)] bg-[var(--color-caution-soft)] px-4 py-3 text-sm font-semibold text-[var(--color-caution-ink)]">
          {waitingCount} photo{waitingCount === 1 ? "" : "s"} from members waiting for your approval
          <span>Review →</span>
        </Link>
      ) : null}
      {!canApprove && canUpload ? (
        <p className="mb-4 text-sm text-[var(--color-muted)]">Photos you add are shared once an admin approves them.</p>
      ) : null}

      {photos.length ? (
        <PhotoGrid photos={photos} allowDownload={album.allow_download as boolean} />
      ) : (
        <EmptyState
          icon="photo"
          title="No photos yet"
          description={canUpload ? "Use Add photos to upload pictures to this album." : "Photos will appear here once they are added."}
        />
      )}
    </div>
  );
}
