import Image from "next/image";
import { PHOTOS, photoSrc, type PhotoKey } from "@/lib/photos";

/**
 * A rounded photograph that eases in from a slight zoom as it scrolls into
 * view (see .photo-frame in globals.css), with an optional soft caption.
 */
export function Photo({
  name,
  className = "",
  sizes = "(min-width: 1024px) 50vw, 100vw",
  priority = false,
  caption,
  rounded = "rounded-[var(--radius-xl)]",
  focus,
  ...rest
}: {
  name: PhotoKey;
  className?: string;
  sizes?: string;
  priority?: boolean;
  caption?: React.ReactNode;
  rounded?: string;
  /** Override the photo's default crop point (CSS object-position). */
  focus?: string;
  "data-static"?: boolean;
}) {
  const p = PHOTOS[name];
  return (
    <figure
      className={`photo-frame ${/\b(absolute|fixed)\b/.test(className) ? "" : "relative"} overflow-hidden bg-[var(--color-canvas-2)] ${rounded} ${className}`}
      data-static={rest["data-static"] ? "" : undefined}
    >
      <Image
        src={photoSrc(p)}
        alt={p.alt}
        fill
        sizes={sizes}
        priority={priority}
        quality={82}
        className="photo-img object-cover"
        style={{ objectPosition: focus ?? p.focus ?? "50% 50%" }}
      />
      {caption ? (
        <figcaption className="absolute inset-x-3 bottom-3 rounded-[var(--radius-md)] bg-[var(--color-surface)]/92 px-3.5 py-2.5 text-[0.8rem] font-medium text-[var(--color-ink-2)] shadow-sm backdrop-blur">
          {caption}
        </figcaption>
      ) : null}
    </figure>
  );
}
