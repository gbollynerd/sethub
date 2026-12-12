import { COVERS } from "@/lib/profile-page";
import { toPosition, type CoverPosition } from "@/lib/cover-position";

const STYLES = new Set<string>([...COVERS.map((c) => c.key), "photo"]);

/**
 * Reads the header picker's fields. Only photos stored in this project's
 * public branding bucket are accepted, so a header can't point anywhere else.
 */
export function eventCoverFromForm(formData: FormData): {
  cover_style: string;
  cover_url: string | null;
  cover_position: CoverPosition | null;
} {
  const style = String(formData.get("cover_style") ?? "brand");
  const url = String(formData.get("cover_url") ?? "").trim();
  const base = `${process.env.NEXT_PUBLIC_SUPABASE_URL ?? ""}/storage/v1/object/public/branding/`;
  const okUrl = url && process.env.NEXT_PUBLIC_SUPABASE_URL && url.startsWith(base) && !/["'()\\\s]/.test(url) ? url : null;
  if (style === "photo" && okUrl) {
    return { cover_style: "photo", cover_url: okUrl, cover_position: toPosition(formData.get("cover_position")) };
  }
  return { cover_style: style !== "photo" && STYLES.has(style) ? style : "brand", cover_url: null, cover_position: null };
}
