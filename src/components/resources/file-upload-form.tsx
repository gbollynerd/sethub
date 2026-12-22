"use client";

import { CharCount } from "@/components/char-count";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Alert, Spinner } from "@/components/forms";
import { IconUpload } from "@/components/icons";

const MAX_MB = 25;

type Kind = "document" | "statement";

/**
 * Uploads one file to private storage and records it, as a document or a
 * financial statement. Storage paths start with the set id so storage rules
 * can check membership.
 */
export function FileUploadForm({
  setId,
  kind,
  categories,
  returnTo,
}: {
  setId: string;
  kind: Kind;
  categories: Array<{ value: string; label: string }>;
  returnTo: string;
}) {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState(categories[0]?.value ?? "general");
  const [periodStart, setPeriodStart] = useState("");
  const [periodEnd, setPeriodEnd] = useState("");
  const [publish, setPublish] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!file) return setError("Choose a file to upload.");
    if (file.size > MAX_MB * 1024 * 1024) return setError(`The file is over ${MAX_MB} MB.`);
    if (!title.trim()) return setError("Add a title.");
    setBusy(true);
    const supabase = createClient();
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) { setBusy(false); return setError("Sign in again to upload."); }

    const ext = (file.name.split(".").pop() || "bin").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 6) || "bin";
    const path = `${setId}/${kind === "document" ? "docs" : "statements"}/${crypto.randomUUID()}.${ext}`;
    const { error: upErr } = await supabase.storage.from("documents").upload(path, file, {
      contentType: file.type || "application/octet-stream",
      upsert: false,
    });
    if (upErr) { setBusy(false); return setError(upErr.message); }

    const base = {
      set_id: setId,
      title: title.trim().slice(0, 160),
      storage_path: path,
      file_name: file.name.slice(0, 200),
      mime_type: file.type || null,
      byte_size: file.size,
      uploaded_by: auth.user.id,
    };
    let waiting = false;
    const { error: rowErr } =
      kind === "document"
        ? await supabase.from("documents").insert({ ...base, description: description.trim() || null, category }).select("status").single()
            .then((r) => { waiting = r.data?.status === "pending"; return r; })
        : await supabase.from("financial_statements").insert({
            ...base,
            summary: description.trim() || null,
            kind: category,
            period_start: periodStart || null,
            period_end: periodEnd || null,
            is_published: publish,
            published_at: publish ? new Date().toISOString() : null,
          });
    if (rowErr) {
      await supabase.storage.from("documents").remove([path]);
      setBusy(false);
      return setError(rowErr.message);
    }
    // A member's upload waits for approval; say so on the page they land on.
    router.push(waiting ? `${returnTo}${returnTo.includes("?") ? "&" : "?"}submitted=1` : returnTo);
    router.refresh();
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      {error ? <Alert tone="error">{error}</Alert> : null}
      <div>
        <label className="field-label" htmlFor="file">File</label>
        <input
          id="file"
          type="file"
          className="field file:mr-3 file:rounded-full file:border-0 file:bg-[var(--color-brand-soft)] file:px-3 file:py-1.5 file:text-sm file:font-semibold"
          onChange={(e) => {
            const f = e.target.files?.[0] ?? null;
            setFile(f);
            if (f && !title) setTitle(f.name.replace(/\.[^.]+$/, ""));
          }}
        />
        <p className="mt-1.5 text-xs text-[var(--color-subtle)]">PDF, Word, Excel or images, up to {MAX_MB} MB.</p>
      </div>
      <div>
        <label className="field-label" htmlFor="title">Title</label>
        <input id="title" className="field" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} required />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="field-label" htmlFor="category">{kind === "document" ? "Category" : "Type"}</label>
          <select id="category" className="field" value={category} onChange={(e) => setCategory(e.target.value)}>
            {categories.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
        </div>
        {kind === "statement" ? (
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="field-label" htmlFor="ps">From</label>
              <input id="ps" type="date" className="field" value={periodStart} onChange={(e) => setPeriodStart(e.target.value)} />
            </div>
            <div>
              <label className="field-label" htmlFor="pe">To</label>
              <input id="pe" type="date" className="field" value={periodEnd} onChange={(e) => setPeriodEnd(e.target.value)} />
            </div>
          </div>
        ) : null}
      </div>
      <div>
        <label className="field-label" htmlFor="desc">{kind === "document" ? "Description" : "Summary"} (optional)</label>
        <textarea id="desc" rows={3} className="field" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={1000} />
        <CharCount length={description.length} max={1000} />
      </div>
      {kind === "statement" ? (
        <label className="flex cursor-pointer items-center gap-2.5 text-sm">
          <input type="checkbox" checked={publish} onChange={(e) => setPublish(e.target.checked)} className="h-4 w-4 accent-[var(--color-brand)]" />
          Publish to all members now
        </label>
      ) : null}
      <button type="submit" disabled={busy} className="btn btn-primary">
        {busy ? <><Spinner /> Uploading…</> : <><IconUpload size={16} /> Upload</>}
      </button>
    </form>
  );
}
