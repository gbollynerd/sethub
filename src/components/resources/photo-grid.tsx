"use client";

import { confirmDialog } from "@/lib/confirm-dialog";
import { useCallback, useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Portal, useModal } from "@/components/portal";
import { IconChevron, IconClose, IconDownload, IconTrash } from "@/components/icons";

export interface GridPhoto {
  id: string;
  url: string;
  path: string;
  name: string | null;
  canDelete: boolean;
  /** Only the uploader (and approvers) see photos that aren't shared yet. */
  status?: "pending" | "approved" | "rejected";
}

/** Photo grid with a full-screen viewer (arrow keys, Escape). */
export function PhotoGrid({ photos, allowDownload = true }: { photos: GridPhoto[]; allowDownload?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState<number | null>(null);
  const [pending, start] = useTransition();
  const close = useCallback(() => setOpen(null), []);
  useModal(open !== null, close);

  useEffect(() => {
    if (open === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") setOpen((i) => (i === null ? i : (i + 1) % photos.length));
      if (e.key === "ArrowLeft") setOpen((i) => (i === null ? i : (i - 1 + photos.length) % photos.length));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, photos.length]);

  const remove = async (p: GridPhoto) => {
    if (!(await confirmDialog("Delete this photo?"))) return;
    start(async () => {
      const supabase = createClient();
      const { error } = await supabase.from("album_media").delete().eq("id", p.id);
      if (!error) await supabase.storage.from("albums").remove([p.path]);
      setOpen(null);
      router.refresh();
    });
  };

  const current = open === null ? null : photos[open];

  return (
    <>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
        {photos.map((p, i) => (
          <li key={p.id}>
            <button
              type="button"
              onClick={() => setOpen(i)}
              className="group relative block aspect-square w-full overflow-hidden rounded-[var(--radius-md)] bg-[var(--color-surface-2)]"
              aria-label={`Open photo ${i + 1}${p.name ? `: ${p.name}` : ""}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.url} alt={p.name ?? ""} loading="lazy" className={`h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04] ${p.status && p.status !== "approved" ? "opacity-60" : ""}`} />
              {p.status === "pending" ? (
                <span className="absolute inset-x-2 bottom-2 rounded-full bg-[var(--color-caution-soft)] px-2 py-1 text-center text-[0.7rem] font-semibold text-[var(--color-caution-ink)]">Waiting for approval</span>
              ) : p.status === "rejected" ? (
                <span className="absolute inset-x-2 bottom-2 rounded-full bg-[var(--color-critical-soft)] px-2 py-1 text-center text-[0.7rem] font-semibold text-[var(--color-critical-ink)]">Not approved</span>
              ) : null}
            </button>
          </li>
        ))}
      </ul>

      {current ? (
        <Portal>
          <div role="dialog" aria-modal="true" aria-label="Photo viewer" className="fixed inset-0 z-[80] flex flex-col bg-black/92 text-white">
            <div className="flex items-center justify-between gap-3 p-3">
              <p className="min-w-0 truncate text-sm text-white/75">{open! + 1} / {photos.length}{current.name ? ` · ${current.name}` : ""}</p>
              <div className="flex items-center gap-1">
                {allowDownload ? (
                  <a href={current.url} download={current.name ?? true} className="btn btn-icon text-white hover:bg-white/10" aria-label="Download photo">
                    <IconDownload size={18} />
                  </a>
                ) : null}
                {current.canDelete ? (
                  <button type="button" onClick={() => remove(current)} disabled={pending} className="btn btn-icon text-white hover:bg-white/10" aria-label="Delete photo">
                    <IconTrash size={18} />
                  </button>
                ) : null}
                <button type="button" onClick={close} className="btn btn-icon text-white hover:bg-white/10" aria-label="Close viewer">
                  <IconClose size={20} />
                </button>
              </div>
            </div>
            <div className="relative flex min-h-0 flex-1 items-center justify-center px-2 pb-6">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={current.url} alt={current.name ?? ""} className="max-h-full max-w-full object-contain" />
              {photos.length > 1 ? (
                <>
                  <button type="button" onClick={() => setOpen((open! - 1 + photos.length) % photos.length)} className="absolute left-2 top-1/2 grid h-11 w-11 -translate-y-1/2 rotate-180 place-items-center rounded-full bg-white/10 hover:bg-white/20" aria-label="Previous photo">
                    <IconChevron size={20} />
                  </button>
                  <button type="button" onClick={() => setOpen((open! + 1) % photos.length)} className="absolute right-2 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-white/10 hover:bg-white/20" aria-label="Next photo">
                    <IconChevron size={20} />
                  </button>
                </>
              ) : null}
            </div>
          </div>
        </Portal>
      ) : null}
    </>
  );
}
