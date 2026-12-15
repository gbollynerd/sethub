"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Alert, Spinner } from "@/components/forms";
import { IconUpload } from "@/components/icons";
import { shrinkImage } from "@/lib/shrink-image";

const MAX_MB = 15;

/** Adds photos to an album: uploads to private storage, then records each one. */
export function AlbumUploader({ setId, albumId }: { setId: string; albumId: string }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const onFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    setError(null);
    const supabase = createClient();
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) {
      setError("Sign in again to upload photos.");
      return;
    }
    const list = Array.from(files);
    const skipped: string[] = [];
    let done = 0;
    let waiting = 0;
    setNotice(null);
    for (const file of list) {
      if (!file.type.startsWith("image/")) { skipped.push(`${file.name} (not an image)`); continue; }
      if (file.size > MAX_MB * 1024 * 1024) { skipped.push(`${file.name} (over ${MAX_MB} MB)`); continue; }
      setBusy(`Uploading ${done + 1} of ${list.length}…`);
      // Resized on the phone first: smaller uploads, and much faster albums for everyone.
      const shrunk = await shrinkImage(file);
      const path = `${setId}/${albumId}/${crypto.randomUUID()}.${shrunk.ext}`;
      const { error: upErr } = await supabase.storage.from("albums").upload(path, shrunk.blob, {
        contentType: shrunk.type, upsert: false, cacheControl: "31536000",
      });
      if (upErr) { skipped.push(`${file.name} (${upErr.message})`); continue; }
      const { data: row, error: rowErr } = await supabase.from("album_media").insert({
        album_id: albumId,
        kind: "image",
        storage_path: path,
        file_name: file.name.slice(0, 200),
        mime_type: shrunk.type,
        byte_size: shrunk.blob.size,
        uploaded_by: auth.user.id,
      }).select("status").single();
      if (row?.status === "pending") waiting++;
      if (rowErr) {
        await supabase.storage.from("albums").remove([path]);
        skipped.push(`${file.name} (${rowErr.message})`);
        continue;
      }
      done++;
    }
    setBusy(null);
    if (input.current) input.current.value = "";
    if (skipped.length) setError(`Not added: ${skipped.join(", ")}`);
    if (waiting) {
      setNotice(`${waiting === 1 ? "Your photo was" : `Your ${waiting} photos were`} sent for approval. Everyone will see ${waiting === 1 ? "it" : "them"} once an admin approves.`);
    }
    if (done) router.refresh();
  };

  return (
    <div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        className="sr-only"
        id={`upload-${albumId}`}
        onChange={(e) => onFiles(e.target.files)}
      />
      <label
        htmlFor={`upload-${albumId}`}
        className={`btn btn-primary btn-sm cursor-pointer ${busy ? "pointer-events-none opacity-70" : ""}`}
      >
        {busy ? <><Spinner /> {busy}</> : <><IconUpload size={15} /> Add photos</>}
      </label>
      {notice ? <div className="mt-3"><Alert tone="success">{notice}</Alert></div> : null}
      {error ? <div className="mt-3"><Alert tone="error">{error}</Alert></div> : null}
    </div>
  );
}
