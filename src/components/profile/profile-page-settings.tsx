"use client";

import { DEFAULT_POSITION, toPosition, type CoverPosition } from "@/lib/cover-position";
import { CoverPositioner } from "@/components/cover/cover-positioner";
import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Alert, Spinner } from "@/components/forms";
import { IconLock } from "@/components/icons";
import { COVERS, coverBackground, orderedSections, type Featured, type ProfileLayout } from "@/lib/profile-page";

interface Option {
  id: string;
  label: string;
}

/**
 * "Your profile page" settings: cover, who sees your cards, pinned card,
 * section order and visibility, and one featured item.
 */
export function ProfilePageSettings({
  membershipId,
  userId,
  profileHref,
  initial,
  cards,
  businesses,
  projects,
  photos,
}: {
  membershipId: string;
  userId: string;
  profileHref: string;
  initial: {
    coverStyle: string | null;
    coverUrl: string | null;
    coverPosition?: unknown;
    cardWall: "everyone" | "me";
    pinnedCardId: string | null;
    layout: ProfileLayout;
    featured: Featured | null;
  };
  cards: Option[];
  businesses: Option[];
  projects: Option[];
  photos: Array<{ id: string; url: string }>;
}) {
  const router = useRouter();
  const [coverStyle, setCoverStyle] = useState(initial.coverStyle ?? "brand");
  const [coverUrl, setCoverUrl] = useState(initial.coverUrl);
  const [coverPosition, setCoverPosition] = useState<CoverPosition>(toPosition(initial.coverPosition));
  const [cardWall, setCardWall] = useState(initial.cardWall);
  const [pinned, setPinned] = useState(initial.pinnedCardId ?? "");
  const [sections, setSections] = useState(orderedSections(initial.layout));
  const [featured, setFeatured] = useState<Featured | null>(initial.featured);
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [pending, start] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);

  const move = (i: number, by: number) =>
    setSections((s) => {
      const next = [...s];
      const j = i + by;
      if (j < 0 || j >= next.length) return s;
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });

  const uploadCover = async (file: File) => {
    setMessage(null);
    if (!file.type.startsWith("image/")) return setMessage({ tone: "error", text: "Choose a photo (JPG, PNG or WebP)." });
    if (file.size > 15 * 1024 * 1024) return setMessage({ tone: "error", text: "That photo is over 15 MB." });
    setUploading(true);
    try {
      // Resize to a 1600px-wide banner so it loads quickly on phones.
      const img = await createImageBitmap(file);
      const width = Math.min(2400, img.width);
      const height = Math.round((img.height / img.width) * width);
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      canvas.getContext("2d")!.drawImage(img, 0, 0, width, height);
      const blob = await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("Could not prepare the photo."))), "image/webp", 0.85));
      const supabase = createClient();
      const path = `${userId}/cover-${Date.now()}.webp`;
      const { error } = await supabase.storage.from("avatars").upload(path, blob, { contentType: "image/webp", upsert: false });
      if (error) throw error;
      setCoverUrl(supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl);
      setCoverStyle("photo");
      setCoverPosition(DEFAULT_POSITION);
    } catch (e) {
      setMessage({ tone: "error", text: e instanceof Error ? e.message : "Upload failed. Try again." });
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const save = () =>
    start(async () => {
      setMessage(null);
      const supabase = createClient();
      const { error: e1 } = await supabase
        .from("profiles")
        .update({
          cover_style: coverStyle,
          cover_url: coverStyle === "photo" ? coverUrl : null,
          cover_position: coverStyle === "photo" && coverUrl ? coverPosition : null,
        })
        .eq("id", userId);
      const { error: e2 } = await supabase
        .from("set_memberships")
        .update({
          card_wall: cardWall,
          pinned_card_id: pinned || null,
          profile_layout: { order: sections.map((s) => s.key), hidden: sections.filter((s) => s.hidden).map((s) => s.key) },
          featured,
        })
        .eq("id", membershipId);
      const err = e1 ?? e2;
      if (err) return setMessage({ tone: "error", text: err.message });
      setMessage({ tone: "success", text: "Saved. Your profile page is updated." });
      router.refresh();
    });

  const featureOptions: Array<{ value: string; label: string }> = [
    { value: "", label: "Nothing featured" },
    ...businesses.map((b) => ({ value: `business:${b.id}`, label: `Business: ${b.label}` })),
    ...projects.map((p) => ({ value: `project:${p.id}`, label: `Project: ${p.label}` })),
  ];

  return (
    <div className="space-y-7" data-testid="profile-page-settings">
      {message ? <Alert tone={message.tone}>{message.text}</Alert> : null}

      {/* Cover */}
      <div>
        <p className="field-label">Cover</p>
        {coverStyle === "photo" && coverUrl ? (
          <div className="mb-3">
            <CoverPositioner url={coverUrl} frame="profile" value={coverPosition} onChange={setCoverPosition} />
          </div>
        ) : (
          <div
            className="mb-3 h-24 rounded-[var(--radius-md)] border border-[var(--color-line)]"
            style={{ background: coverBackground(coverStyle, null) }}
            role="img"
            aria-label="Cover preview"
          />
        )}
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
          {COVERS.map((c) => (
            <button
              key={c.key}
              type="button"
              onClick={() => setCoverStyle(c.key)}
              aria-pressed={coverStyle === c.key}
              aria-label={c.name}
              title={c.name}
              className={`h-11 rounded-[var(--radius-sm)] ring-offset-2 transition ${coverStyle === c.key ? "ring-2 ring-[var(--color-brand)]" : ""}`}
              style={{ background: c.css }}
            />
          ))}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <label className="btn btn-ghost btn-sm cursor-pointer">
            {uploading ? <Spinner /> : null} {coverUrl ? "Upload a different photo" : "Upload a photo"}
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              onChange={(e) => e.target.files?.[0] && uploadCover(e.target.files[0])}
            />
          </label>
          {coverUrl ? (
            <button type="button" onClick={() => setCoverStyle("photo")} className={`btn btn-sm ${coverStyle === "photo" ? "btn-soft" : "btn-quiet"}`}>
              Use my photo
            </button>
          ) : null}
        </div>
        <p className="mt-1.5 text-xs text-[var(--color-subtle)]">Your cover shows on your profile in every set you belong to.</p>
      </div>

      {/* Cards */}
      <div>
        <p className="field-label">Who sees the cards sent to you</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {([
            ["everyone", "Everyone in this set", "Classmates can read your cards and sign your birthday wall."],
            ["me", "Only me", "Each sender still sees their own card."],
          ] as const).map(([value, title, hint]) => (
            <label
              key={value}
              className={`flex cursor-pointer gap-3 rounded-[var(--radius-md)] border p-3.5 ${cardWall === value ? "border-[var(--color-brand)] bg-[var(--color-brand-soft)]" : "border-[var(--color-line)]"}`}
            >
              <input type="radio" name="card_wall" className="mt-1 accent-[var(--color-brand)]" checked={cardWall === value} onChange={() => setCardWall(value)} />
              <span>
                <span className="block text-sm font-semibold">{title}</span>
                <span className="block text-xs text-[var(--color-muted)]">{hint}</span>
              </span>
            </label>
          ))}
        </div>
        {cards.length ? (
          <div className="mt-4">
            <label className="field-label" htmlFor="pinned-card">Pin a favourite card</label>
            <select id="pinned-card" className="field" value={pinned} onChange={(e) => setPinned(e.target.value)}>
              <option value="">No pinned card</option>
              {cards.map((c) => (
                <option key={c.id} value={c.id}>{c.label}</option>
              ))}
            </select>
            <p className="mt-1.5 text-xs text-[var(--color-subtle)]">It shows first on your card wall.</p>
          </div>
        ) : null}
      </div>

      {/* Sections */}
      <div>
        <p className="field-label">Sections on your profile</p>
        <p className="mb-2 text-xs text-[var(--color-subtle)]">Use the arrows to change the order. Untick a section to hide it.</p>
        <ul className="divide-y divide-[var(--color-line)] rounded-[var(--radius-md)] border border-[var(--color-line)]">
          {sections.map((s, i) => (
            <li key={s.key} className="flex items-center gap-3 px-3.5 py-2.5" data-testid="section-row">
              <input
                type="checkbox"
                aria-label={`Show ${s.label}`}
                className="h-4 w-4 accent-[var(--color-brand)]"
                checked={!s.hidden}
                onChange={() => setSections((all) => all.map((x) => (x.key === s.key ? { ...x, hidden: !x.hidden } : x)))}
              />
              <span className={`min-w-0 flex-1 text-sm ${s.hidden ? "text-[var(--color-subtle)] line-through" : "font-medium"}`}>{s.label}</span>
              <button type="button" onClick={() => move(i, -1)} disabled={i === 0} className="btn btn-quiet btn-icon h-8 w-8 p-0" aria-label={`Move ${s.label} up`}>↑</button>
              <button type="button" onClick={() => move(i, 1)} disabled={i === sections.length - 1} className="btn btn-quiet btn-icon h-8 w-8 p-0" aria-label={`Move ${s.label} down`}>↓</button>
            </li>
          ))}
        </ul>
      </div>

      {/* Featured */}
      <div>
        <label className="field-label" htmlFor="featured">Feature one thing at the top</label>
        <select
          id="featured"
          className="field"
          value={featured && featured.kind !== "photo" ? `${featured.kind}:${featured.id}` : ""}
          onChange={(e) => {
            const [kind, id] = e.target.value.split(":");
            setFeatured(kind ? { kind: kind as Featured["kind"], id } : null);
          }}
        >
          {featureOptions.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
        {photos.length ? (
          <>
            <p className="mt-3 text-xs text-[var(--color-subtle)]">Or a photo from this set's albums:</p>
            <div className="mt-2 grid grid-cols-4 gap-2 sm:grid-cols-6">
              {photos.map((p) => {
                const on = featured?.kind === "photo" && featured.id === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setFeatured(on ? null : { kind: "photo", id: p.id })}
                    aria-pressed={on}
                    aria-label="Feature this photo"
                    className={`aspect-square overflow-hidden rounded-[var(--radius-sm)] ring-offset-2 ${on ? "ring-2 ring-[var(--color-brand)]" : ""}`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p.url} alt="" className="h-full w-full object-cover" loading="lazy" />
                  </button>
                );
              })}
            </div>
          </>
        ) : null}
      </div>

      {/* Privacy */}
      <div className="rounded-[var(--radius-md)] bg-[var(--color-surface-2)] p-4">
        <p className="flex items-center gap-2 text-sm font-semibold"><IconLock size={14} /> Who sees your details</p>
        <p className="mt-1 text-xs leading-relaxed text-[var(--color-muted)]">
          Choose who sees your work, location, house, hostel, business, birthday and WhatsApp button in your account's privacy settings. Your profile page follows them.
        </p>
        <Link href="/account#privacy" className="btn btn-ghost btn-sm mt-3">Privacy settings</Link>
      </div>

      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={save} disabled={pending || uploading} className="btn btn-primary">
          {pending ? <><Spinner /> Saving…</> : "Save profile page"}
        </button>
        <Link href={profileHref} className="btn btn-ghost">View my profile</Link>
      </div>
    </div>
  );
}
