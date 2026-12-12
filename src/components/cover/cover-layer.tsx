import { coverBackground } from "@/lib/profile-page";
import { coverImageStyle, toPosition } from "@/lib/cover-position";

/**
 * Fills its (relative, overflow-hidden) parent with a header: a pattern, or a
 * photo positioned and zoomed as its owner set it. Works on every width
 * because the focal point, not a fixed crop, is what's stored.
 */
export function CoverLayer({
  style,
  url,
  position,
  alt = "",
}: {
  style: string | null | undefined;
  url: string | null | undefined;
  position?: unknown;
  alt?: string;
}) {
  if (style === "photo" && url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={url}
        alt={alt}
        draggable={false}
        className="pointer-events-none absolute inset-0 h-full w-full select-none"
        style={coverImageStyle(toPosition(position))}
      />
    );
  }
  return <div aria-hidden="true" className="absolute inset-0" style={{ background: coverBackground(style, null) }} />;
}
