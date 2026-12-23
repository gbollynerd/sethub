import Link from "next/link";
import { Pagination } from "@/components/pagination";
import { readPaging } from "@/lib/paging";
import { signAlbumPaths } from "@/lib/album-photos";
import { createClient } from "@/lib/supabase/server";
import { can, getWorkspace } from "@/lib/workspace";
import { Badge, EmptyState, PageHeader } from "@/components/ui";
import { IconPhoto, IconPlus } from "@/components/icons";
import { first } from "@/lib/rows";
import { formatDate, titleCase } from "@/lib/format";

export const metadata = { title: "Albums" };
export const dynamic = "force-dynamic";

export default async function AlbumsPage({ params, searchParams }: { params: Promise<{ setId: string }>; searchParams: Promise<{ page?: string }> }) {
  const { setId } = await params;
  const sp = await searchParams;
  const ws = await getWorkspace(setId);
  const supabase = await createClient();
  const pg = readPaging(sp, { allowed: [24], defaultPer: 24 });

  const { data: albums, count: albumsTotal } = await supabase
    .from("albums")
    .select("id, title, description, cover_url, kind, taken_on, media_count, created_at, set_departments ( name ), events ( title ), album_media ( storage_path, sort_order, created_at, status )", { count: "exact" })
    .eq("set_id", setId)
    .order("created_at", { ascending: false })
    .order("sort_order", { referencedTable: "album_media" })
    .limit(1, { referencedTable: "album_media" })
    .range(pg.from, pg.to);

  // Covers: the first photo in each album (private storage, so sign it).
  const coverPath = (a: { album_media?: unknown }) => {
    const rows = ((a.album_media ?? []) as Array<{ storage_path: string; sort_order: number; created_at: string; status: string }>)
      .filter((x) => x.status === "approved")
      .sort((x, y) => x.sort_order - y.sort_order || x.created_at.localeCompare(y.created_at));
    return rows[0]?.storage_path ?? null;
  };
  const covers = await signAlbumPaths(supabase, (albums ?? []).map((a) => coverPath(a)).filter((p): p is string => !!p));

  return (
    <div className="mx-auto max-w-[76rem]">
      <PageHeader
        eyebrow={ws.set.name}
        title="Albums & galleries"
        description="Photos from reunions, events and school days, shared with the set."
        action={
          can(ws, "albums.manage") ? (
            <Link href={`/s/${setId}/resources/albums/new`} className="btn btn-primary btn-sm">
              <IconPlus size={15} /> New album
            </Link>
          ) : undefined
        }
      />

      {!albums?.length ? (
        <EmptyState
          icon="photo"
          title="No albums yet"
          description={can(ws, "albums.manage") ? "Create an album to start sharing photos with the set." : "Photos from your set will appear here."}
          action={
            can(ws, "albums.manage") ? (
              <Link href={`/s/${setId}/resources/albums/new`} className="btn btn-primary btn-sm">Create the first album</Link>
            ) : undefined
          }
        />
      ) : (
        <div className="stagger grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {albums.map((a) => {
            const dept = first(a.set_departments) as { name: string } | null;
            return (
              <Link key={a.id} href={`/s/${setId}/resources/albums/${a.id}`} className="card card-hover overflow-hidden p-0">
                <div className="relative aspect-[4/3] bg-[var(--color-surface-2)]">
                  {covers.get(coverPath(a) ?? "") ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={covers.get(coverPath(a) ?? "")} alt={a.title} className="h-full w-full object-cover" />
                  ) : (
                    <span className="grid h-full w-full place-items-center text-[var(--color-line-strong)]">
                      <IconPhoto size={46} />
                    </span>
                  )}
                  <span className="absolute bottom-2.5 right-2.5 chip bg-[var(--color-surface)]/92">
                    {a.media_count} photos
                  </span>
                </div>
                <div className="p-4">
                  <h2 className="truncate font-display text-[0.98rem] font-semibold">{a.title}</h2>
                  <p className="mt-0.5 truncate text-sm text-[var(--color-muted)]">
                    {a.taken_on ? formatDate(a.taken_on) : formatDate(a.created_at)}
                  </p>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    <Badge>{titleCase(a.kind)}</Badge>
                    {dept ? <Badge tone="plum">{dept.name}</Badge> : null}
                    {(first(a.events) as { title: string } | null) ? <Badge tone="brand" icon="calendar">{(first(a.events) as { title: string }).title}</Badge> : null}
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
      <Pagination path={`/s/${setId}/resources/albums`} searchParams={sp as Record<string, string | undefined>} page={pg.page} per={pg.per} total={albumsTotal ?? 0} noun="albums" />
    </div>
  );
}
