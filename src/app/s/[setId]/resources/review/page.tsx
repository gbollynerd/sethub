import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { can, getWorkspace } from "@/lib/workspace";
import { Badge, Card, EmptyState, PageHeader, SectionHeader } from "@/components/ui";
import { ReviewActions } from "@/components/resources/review-actions";
import { IconDocument, IconDownload, IconLink } from "@/components/icons";
import { signAlbumPaths } from "@/lib/album-photos";
import { formatDate, titleCase } from "@/lib/format";
import { first } from "@/lib/rows";
import { safeHref } from "@/lib/validate";

export const metadata = { title: "Waiting for approval" };
export const dynamic = "force-dynamic";

type Who = { display_name: string | null } | null;

/**
 * Everything members added to Resources that isn't shared yet, for the people
 * who approve it: documents (documents.manage), photos (albums.manage) and
 * links (links.manage). The set owner sees all three.
 */
export default async function ResourceReviewPage({ params }: { params: Promise<{ setId: string }> }) {
  const { setId } = await params;
  const ws = await getWorkspace(setId);
  const supabase = await createClient();
  const canDocs = can(ws, "documents.manage");
  const canPhotos = can(ws, "albums.manage");
  const canLinks = can(ws, "links.manage");

  if (!canDocs && !canPhotos && !canLinks) {
    return (
      <EmptyState
        icon="lock"
        title="Only admins approve resources"
        description="When you add a document, photo or link, an admin checks it before it's shared with the set."
      />
    );
  }

  const [{ data: docs }, { data: photos }, { data: links }] = await Promise.all([
    canDocs
      ? supabase.from("documents")
          .select("id, title, description, category, file_name, byte_size, created_at, profiles!documents_uploaded_by_fkey ( display_name )")
          .eq("set_id", setId).eq("status", "pending").order("created_at").limit(100)
      : Promise.resolve({ data: [] as never[] }),
    canPhotos
      ? supabase.from("album_media")
          .select("id, storage_path, file_name, created_at, albums!inner ( id, title, set_id ), profiles!album_media_uploaded_by_fkey ( display_name )")
          .eq("albums.set_id", setId).eq("status", "pending").order("created_at").limit(200)
      : Promise.resolve({ data: [] as never[] }),
    canLinks
      ? supabase.from("useful_links")
          .select("id, title, url, description, category, created_at, profiles!useful_links_created_by_fkey ( display_name )")
          .eq("set_id", setId).eq("status", "pending").order("created_at").limit(100)
      : Promise.resolve({ data: [] as never[] }),
  ]);
  const urls = await signAlbumPaths(supabase, (photos ?? []).map((p) => p.storage_path as string));
  const total = (docs?.length ?? 0) + (photos?.length ?? 0) + (links?.length ?? 0);

  return (
    <div className="mx-auto max-w-[76rem]">
      <Link href={`/s/${setId}/resources`} className="btn btn-quiet btn-sm mb-4">← Resources</Link>
      <PageHeader
        eyebrow={ws.set.name}
        title="Waiting for approval"
        description="Members added these. They're hidden from the set until you approve them; the member is told either way."
      />

      {!total ? (
        <EmptyState icon="check" title="Nothing waiting" description="New documents, photos and links from members will appear here." />
      ) : (
        <div className="space-y-8">
          {photos?.length ? (
            <section>
              <SectionHeader title={`Photos (${photos.length})`} />
              <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {photos.map((p) => {
                  const album = first(p.albums) as { id: string; title: string } | null;
                  const who = first(p.profiles) as Who;
                  const url = urls.get(p.storage_path as string);
                  return (
                    <li key={p.id as string} className="card overflow-hidden p-0">
                      {url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <a href={url} target="_blank" rel="noopener noreferrer"><img src={url} alt={(p.file_name as string) ?? ""} className="aspect-[4/3] w-full object-cover" loading="lazy" /></a>
                      ) : (
                        <div className="aspect-[4/3] w-full bg-[var(--color-surface-2)]" />
                      )}
                      <div className="space-y-2.5 p-3.5">
                        <p className="text-sm">
                          <span className="font-semibold">{who?.display_name ?? "A member"}</span>
                          <span className="text-[var(--color-muted)]"> · to </span>
                          {album ? <Link href={`/s/${setId}/resources/albums/${album.id}`} className="font-semibold text-[var(--color-brand-dark)]">{album.title}</Link> : "an album"}
                        </p>
                        <p className="text-xs text-[var(--color-subtle)]">{formatDate(p.created_at as string)}</p>
                        <ReviewActions table="album_media" id={p.id as string} label="this photo" />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}

          {docs?.length ? (
            <section>
              <SectionHeader title={`Documents (${docs.length})`} />
              <ul className="space-y-3">
                {docs.map((d) => {
                  const who = first(d.profiles) as Who;
                  return (
                    <li key={d.id as string}>
                      <Card>
                        <div className="flex flex-wrap items-start gap-3.5">
                          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[var(--radius-sm)] bg-[var(--color-brand-soft)] text-[var(--color-brand-dark)]"><IconDocument size={18} /></span>
                          <div className="min-w-0 flex-1">
                            <p className="flex flex-wrap items-center gap-2 font-display font-semibold">{d.title as string} <Badge>{titleCase(d.category as string)}</Badge></p>
                            <p className="mt-0.5 truncate text-sm text-[var(--color-muted)]">
                              {d.file_name as string}{d.byte_size ? ` · ${(Number(d.byte_size) / 1024 / 1024).toFixed(1)} MB` : ""} · {who?.display_name ?? "A member"} · {formatDate(d.created_at as string)}
                            </p>
                            {d.description ? <p className="mt-2 text-sm">{d.description as string}</p> : null}
                          </div>
                          <a href={`/s/${setId}/files/document/${d.id}`} className="btn btn-ghost btn-sm"><IconDownload size={14} /> Open</a>
                        </div>
                        <div className="mt-3.5 border-t border-[var(--color-line)] pt-3.5">
                          <ReviewActions table="documents" id={d.id as string} label={`"${d.title}"`} />
                        </div>
                      </Card>
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}

          {links?.length ? (
            <section>
              <SectionHeader title={`Links (${links.length})`} />
              <ul className="space-y-3">
                {links.map((l) => {
                  const who = first(l.profiles) as Who;
                  return (
                    <li key={l.id as string}>
                      <Card>
                        <div className="flex flex-wrap items-start gap-3.5">
                          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[var(--radius-sm)] bg-[var(--color-caution-soft)] text-[var(--color-caution-ink)]"><IconLink size={18} /></span>
                          <div className="min-w-0 flex-1">
                            <p className="font-display font-semibold">{l.title as string}</p>
                            <a href={safeHref(l.url as string)} target="_blank" rel="noopener noreferrer" className="block truncate text-sm text-[var(--color-brand-dark)] underline-offset-2 hover:underline">{l.url as string}</a>
                            <p className="mt-0.5 text-xs text-[var(--color-subtle)]">{who?.display_name ?? "A member"} · {formatDate(l.created_at as string)}{l.description ? ` · ${l.description}` : ""}</p>
                          </div>
                        </div>
                        <div className="mt-3.5 border-t border-[var(--color-line)] pt-3.5">
                          <ReviewActions table="useful_links" id={l.id as string} label={`"${l.title}"`} />
                        </div>
                      </Card>
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}
        </div>
      )}
    </div>
  );
}
