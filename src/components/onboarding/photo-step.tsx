"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Spinner } from "@/components/forms";
import { Avatar } from "@/components/ui";
import { IconCheck, IconPhoto } from "@/components/icons";
import { openPhoto, PhotoError } from "@/lib/open-photo";

const SIZE = 512;

/** Centre-crops a picture to a square and shrinks it, so uploads stay small. */
async function squareBlob(file: File): Promise<Blob> {
  const { image: img, close } = await openPhoto(file);
  try {
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = SIZE;
    const ctx = canvas.getContext("2d");
    if (!ctx || !side) throw new Error("no canvas");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, SIZE, SIZE);
    ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, SIZE, SIZE);
    // Browsers that can't write WebP hand back a PNG, so the real type is used below.
    return await new Promise<Blob>((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error("no blob"))), "image/webp", 0.9));
  } finally {
    close();
  }
}

/** "Add your photo" while joining. Saves straight away; hidden if they already have one. */
export function PhotoStep() {
  const input = useRef<HTMLInputElement>(null);
  const [me, setMe] = useState<{ id: string; name: string } | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let on = true;
    (async () => {
      const supabase = createClient();
      const { data } = await supabase.auth.getUser();
      if (!data.user) return;
      const { data: p } = await supabase.from("profiles").select("display_name, avatar_url").eq("id", data.user.id).maybeSingle();
      if (on && !p?.avatar_url) setMe({ id: data.user.id, name: (p?.display_name as string | null) ?? "You" });
    })();
    return () => {
      on = false;
    };
  }, []);

  if (!me) return null;

  const pick = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const blob = await squareBlob(file);
      const type = blob.type === "image/png" ? "png" : "webp";
      const path = `${me.id}/avatar-${Date.now()}.${type}`;
      const supabase = createClient();
      const { error: up } = await supabase.storage.from("avatars").upload(path, blob, { contentType: `image/${type}` });
      if (up) throw up;
      const next = supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl;
      const { error: save } = await supabase.from("profiles").update({ avatar_url: next }).eq("id", me.id);
      if (save) throw save;
      setUrl(next);
    } catch (e) {
      setError(e instanceof PhotoError ? e.message : "That photo didn't upload. Try another one, or add it later from your profile.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex items-center gap-4 rounded-[var(--radius-md)] border border-[var(--color-line)] p-3.5 sm:col-span-2">
      <Avatar name={me.name} src={url} size={56} />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">{url ? "Looking good" : "Add your photo"}</p>
        <p className="text-xs text-[var(--color-muted)]" aria-live="polite">
          {error ? <span className="text-[var(--color-critical-ink)]">{error}</span> : url ? "Your classmates will see this photo." : "It helps classmates recognise you."}
        </p>
      </div>
      <input ref={input} type="file" accept="image/*,.heic,.heif" className="sr-only" tabIndex={-1} aria-label="Your photo" onChange={(e) => {
        const file = e.target.files?.[0];
        e.target.value = ""; // so picking the same photo again still counts
        void pick(file);
      }} />
      <button type="button" className="btn btn-ghost btn-sm shrink-0" disabled={busy} onClick={() => input.current?.click()}>
        {busy ? <Spinner /> : url ? <IconCheck size={14} /> : <IconPhoto size={14} />} {url ? "Change" : "Choose"}
      </button>
    </div>
  );
}
