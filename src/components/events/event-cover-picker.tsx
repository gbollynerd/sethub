"use client";

import { useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Alert, Spinner } from "@/components/forms";
import { COVERS, coverBackground } from "@/lib/profile-page";
import { DEFAULT_POSITION, toPosition, type CoverPosition } from "@/lib/cover-position";
import { CoverPositioner } from "@/components/cover/cover-positioner";

/**
 * Header picker for an event: one of the cover patterns, or an uploaded
 * photo. Writes cover_style / cover_url as hidden inputs, so it sits inside
 * the event form and saves with it.
 */
export function EventCoverPicker({
  setId,
  eventId,
  initialStyle,
  initialUrl,
  initialPosition = null,
}: {
  setId: string;
  eventId?: string;
  initialStyle: string | null;
  initialUrl: string | null;
  initialPosition?: unknown;
}) {
  const [style, setStyle] = useState<string>(initialStyle ?? (initialUrl ? "photo" : "brand"));
  const [url, setUrl] = useState<string | null>(initialUrl);
  const [position, setPosition] = useState<CoverPosition>(toPosition(initialPosition));
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const upload = async (file: File) => {
    setError(null);
    if (!file.type.startsWith("image/")) return setError("Choose a photo (JPG, PNG or WebP).");
    if (file.size > 15 * 1024 * 1024) return setError("That photo is over 15 MB.");
    setUploading(true);
    try {
      // 2400px wide leaves room to zoom in while staying quick on phones.
      const img = await createImageBitmap(file);
      const width = Math.min(2400, img.width);
      const height = Math.round((img.height / img.width) * width);
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      canvas.getContext("2d")!.drawImage(img, 0, 0, width, height);
      const blob = await new Promise<Blob>((res, rej) =>
        canvas.toBlob((b) => (b ? res(b) : rej(new Error("Could not prepare the photo."))), "image/webp", 0.85),
      );
      const supabase = createClient();
      const path = `${setId}/events/${eventId ?? "new"}-${Date.now()}.webp`;
      const { error: upErr } = await supabase.storage.from("branding").upload(path, blob, { contentType: "image/webp" });
      if (upErr) throw new Error(/row-level|permission/i.test(upErr.message) ? "You don't have permission to upload event photos." : upErr.message);
      setUrl(supabase.storage.from("branding").getPublicUrl(path).data.publicUrl);
      setStyle("photo");
      setPosition(DEFAULT_POSITION);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed. Try again.");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  return (
    <fieldset className="min-w-0">
      <legend className="field-label">Header</legend>
      <input type="hidden" name="cover_style" value={style} />
      <input type="hidden" name="cover_url" value={style === "photo" && url ? url : ""} />
      <input type="hidden" name="cover_position" value={JSON.stringify(position)} />

      {style === "photo" && url ? (
        <div className="mb-3">
          <CoverPositioner url={url} frame="event" value={position} onChange={setPosition} />
        </div>
      ) : (
        <div
          role="img"
          aria-label={`Header preview: ${COVERS.find((c) => c.key === style)?.name ?? "SetHub"} pattern`}
          className="mb-3 h-28 rounded-[var(--radius-md)] border border-[var(--color-line)] sm:h-36"
          style={{ background: coverBackground(style, null) }}
        />
      )}

      <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
        {COVERS.map((c) => (
          <button
            key={c.key}
            type="button"
            onClick={() => setStyle(c.key)}
            aria-pressed={style === c.key}
            aria-label={`${c.name} pattern`}
            title={c.name}
            className={`h-11 rounded-[var(--radius-sm)] ring-offset-2 transition ${style === c.key ? "ring-2 ring-[var(--color-brand)]" : ""}`}
            style={{ background: c.css }}
          />
        ))}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <label className="btn btn-ghost btn-sm cursor-pointer focus-within:outline focus-within:outline-2 focus-within:outline-[var(--color-brand)]">
          {uploading ? <Spinner /> : null} {url ? "Upload a different photo" : "Upload a header photo"}
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            disabled={uploading}
            onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])}
          />
        </label>
        {url && style !== "photo" ? (
          <button type="button" onClick={() => setStyle("photo")} className="btn btn-quiet btn-sm">Use the photo</button>
        ) : null}
        {url && style === "photo" ? (
          <button type="button" onClick={() => setStyle("brand")} className="btn btn-quiet btn-sm">Remove photo</button>
        ) : null}
      </div>
      <p className="mt-1.5 text-xs text-[var(--color-subtle)]">Any photo works: after uploading, drag and zoom it to fit. It shows at the top of the event page and on event cards.</p>
      {error ? <div className="mt-2"><Alert tone="error">{error}</Alert></div> : null}
    </fieldset>
  );
}
