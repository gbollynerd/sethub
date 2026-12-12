"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Alert, Spinner } from "@/components/forms";
import { IconLock, IconSchool, IconUpload } from "@/components/icons";

type Choice = "school" | "set";

/**
 * Square-crops and shrinks a logo to 256px WebP (keeps transparency). Logos
 * show at 52px at most and load on every page, so small files matter most.
 */
async function prepareLogo(file: File): Promise<Blob> {
  const img = await createImageBitmap(file);
  const side = Math.min(img.width, img.height);
  const size = Math.min(256, side);
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  canvas
    .getContext("2d")!
    .drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
  return new Promise<Blob>((res, rej) =>
    canvas.toBlob((b) => (b ? res(b) : rej(new Error("Could not prepare the logo."))), "image/webp", 0.85),
  );
}

/**
 * A set shows either its own logo or its school's. The school logo is shared
 * by every set at that school, so a set admin can add one when the school has
 * none; changing an existing one goes through SetHub support.
 */
export function SetLogoSettings({
  setId,
  schoolName,
  initialSetLogo,
  initialSchoolLogo,
  initialChoice,
}: {
  setId: string;
  schoolName: string;
  initialSetLogo: string | null;
  initialSchoolLogo: string | null;
  initialChoice: Choice;
}) {
  const router = useRouter();
  const [setLogo, setSetLogo] = useState(initialSetLogo);
  const [schoolLogo, setSchoolLogo] = useState(initialSchoolLogo);
  const [choice, setChoice] = useState<Choice>(initialChoice);
  const [busy, setBusy] = useState<"set" | "school" | null>(null);
  const [step, setStep] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [pending, start] = useTransition();
  const setFile = useRef<HTMLInputElement>(null);
  const schoolFile = useRef<HTMLInputElement>(null);

  const showing = choice === "set" ? setLogo || schoolLogo : schoolLogo || setLogo;

  async function upload(kind: "set" | "school", file: File) {
    setMessage(null);
    if (!file.type.startsWith("image/")) return setMessage({ tone: "error", text: "Choose an image (PNG, JPG, WebP or SVG)." });
    if (file.size > 10 * 1024 * 1024) return setMessage({ tone: "error", text: "That image is over 10 MB." });
    setBusy(kind);
    // Show the new logo straight away while it uploads.
    const preview = URL.createObjectURL(file);
    const before = { setLogo, schoolLogo, choice };
    if (kind === "set") { setSetLogo(preview); setChoice("set"); } else setSchoolLogo(preview);
    try {
      const supabase = createClient();
      setStep("Preparing…");
      const blob = await prepareLogo(file);
      const path = `${setId}/${kind === "set" ? "logo" : "school-logo"}-${Date.now()}.webp`;
      setStep("Uploading…");
      // Each upload gets a new file name, so it can be cached for a year.
      const { error: upErr } = await supabase.storage.from("branding").upload(path, blob, { contentType: "image/webp", cacheControl: "31536000" });
      if (upErr) throw new Error(/row-level|permission/i.test(upErr.message) ? "Only set administrators can upload logos." : upErr.message);
      const url = supabase.storage.from("branding").getPublicUrl(path).data.publicUrl;
      setStep("Saving…");

      if (kind === "set") {
        // A freshly uploaded set logo is what the admin wants to see.
        const { error } = await supabase.from("sets").update({ logo_url: url, logo_choice: "set" }).eq("id", setId).select("id").single();
        if (error) throw new Error("The logo uploaded but couldn't be saved. Try again.");
        setSetLogo(url);
        setChoice("set");
        setMessage({ tone: "success", text: "Set logo saved and in use." });
      } else {
        const { error } = await supabase.rpc("set_school_logo", { p_set: setId, p_url: url });
        if (error) throw new Error(error.message);
        setSchoolLogo(url);
        setMessage({ tone: "success", text: `Added the logo for ${schoolName}. Every set at this school can now use it.` });
      }
      router.refresh();
    } catch (e) {
      // Put back what was there before.
      setSetLogo(before.setLogo); setSchoolLogo(before.schoolLogo); setChoice(before.choice);
      setMessage({ tone: "error", text: e instanceof Error ? e.message : "Upload failed. Try again." });
    } finally {
      URL.revokeObjectURL(preview);
      setStep(null);
      setBusy(null);
      if (setFile.current) setFile.current.value = "";
      if (schoolFile.current) schoolFile.current.value = "";
    }
  }

  const save = (patch: { logo_choice?: Choice; logo_url?: null }, done: string) =>
    start(async () => {
      setMessage(null);
      const { error } = await createClient().from("sets").update(patch).eq("id", setId).select("id").single();
      if (error) return setMessage({ tone: "error", text: "That didn't save. Please try again." });
      if (patch.logo_choice) setChoice(patch.logo_choice);
      if (patch.logo_url === null) {
        setSetLogo(null);
        setChoice("school");
      }
      setMessage({ tone: "success", text: done });
      router.refresh();
    });

  return (
    <div className="space-y-5">
      {message ? <Alert tone={message.tone}>{message.text}</Alert> : null}

      <div className="grid gap-4 sm:grid-cols-2">
        {/* School logo */}
        <div className="rounded-[var(--radius-md)] border border-[var(--color-line)] p-4">
          <div className="flex items-center gap-3">
            <LogoPreview url={schoolLogo} label={`${schoolName} logo`} fallback={<IconSchool size={26} />} />
            <div className="min-w-0">
              <p className="font-display text-sm font-semibold">School logo</p>
              <p className="text-xs text-[var(--color-muted)]">Shared by every set at {schoolName}.</p>
            </div>
          </div>
          {schoolLogo ? (
            <p className="mt-3 flex items-start gap-2 text-xs leading-relaxed text-[var(--color-subtle)]">
              <IconLock size={14} className="mt-0.5 shrink-0" /> To replace the school logo, contact SetHub support so other sets aren&apos;t changed by surprise.
            </p>
          ) : (
            <label className="btn btn-ghost btn-sm mt-3 cursor-pointer focus-within:outline focus-within:outline-2 focus-within:outline-[var(--color-brand)]">
              {busy === "school" ? <><Spinner /> {step}</> : <><IconUpload size={15} /> Add the school logo</>}
              <input ref={schoolFile} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="sr-only" disabled={busy !== null}
                onChange={(e) => e.target.files?.[0] && upload("school", e.target.files[0])} />
            </label>
          )}
        </div>

        {/* Set logo */}
        <div className="rounded-[var(--radius-md)] border border-[var(--color-line)] p-4">
          <div className="flex items-center gap-3">
            <LogoPreview url={setLogo} label="This set's logo" fallback={<IconUpload size={24} />} />
            <div className="min-w-0">
              <p className="font-display text-sm font-semibold">Set logo</p>
              <p className="text-xs text-[var(--color-muted)]">Your class or association crest.</p>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <label className="btn btn-ghost btn-sm cursor-pointer focus-within:outline focus-within:outline-2 focus-within:outline-[var(--color-brand)]">
              {busy === "set" ? <><Spinner /> {step}</> : <><IconUpload size={15} /> {setLogo ? "Replace" : "Upload set logo"}</>}
              <input ref={setFile} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="sr-only" disabled={busy !== null}
                onChange={(e) => e.target.files?.[0] && upload("set", e.target.files[0])} />
            </label>
            {setLogo ? (
              <button type="button" className="btn btn-quiet btn-sm" disabled={pending}
                onClick={() => save({ logo_url: null, logo_choice: "school" }, "Set logo removed.")}>
                Remove
              </button>
            ) : null}
          </div>
        </div>
      </div>

      <fieldset>
        <legend className="field-label">Show on this set</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {([
            ["school", "School logo", schoolLogo ? "The default." : "Not added yet. The set logo shows until it is."],
            ["set", "Set logo", setLogo ? "Your own crest." : "Upload one first. The school logo shows until then."],
          ] as const).map(([value, title, hint]) => (
            <label key={value}
              className={`flex cursor-pointer gap-3 rounded-[var(--radius-md)] border p-3.5 ${choice === value ? "border-[var(--color-brand)] bg-[var(--color-brand-soft)]" : "border-[var(--color-line)]"}`}>
              <input type="radio" name="logo_choice" value={value} className="mt-1 accent-[var(--color-brand)]"
                checked={choice === value} disabled={pending}
                onChange={() => save({ logo_choice: value }, value === "set" ? "This set now shows its own logo." : "This set now shows the school logo.")} />
              <span>
                <span className="block text-sm font-semibold">{title}</span>
                <span className="block text-xs text-[var(--color-muted)]">{hint}</span>
              </span>
            </label>
          ))}
        </div>
        <p className="mt-2 text-xs text-[var(--color-subtle)]">
          {showing ? "Members see the logo in the menu, the top bar, invites and the join page." : "With no logo, members see the school's initials."}
        </p>
      </fieldset>
    </div>
  );
}

function LogoPreview({ url, label, fallback }: { url: string | null; label: string; fallback: React.ReactNode }) {
  return (
    <span className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-full border border-[var(--color-line)] bg-[var(--color-surface-2)] text-[var(--color-subtle)]">
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={label} className="h-full w-full object-cover" />
      ) : (
        <span aria-hidden="true">{fallback}</span>
      )}
    </span>
  );
}
