/**
 * Shrinks a photo on the device before upload, so albums and chat don't store
 * (and every member doesn't download) 5–12 MB camera originals over mobile data.
 * Longest edge capped at `maxEdge`, re-encoded as WebP. GIFs and SVGs, and
 * anything the browser can't decode, are returned untouched, as is a result
 * that wouldn't be smaller than the original.
 */
export async function shrinkImage(
  file: File,
  { maxEdge = 2048, quality = 0.82 }: { maxEdge?: number; quality?: number } = {},
): Promise<{ blob: Blob; type: string; ext: string; changed: boolean }> {
  const untouched = {
    blob: file as Blob,
    type: file.type || "application/octet-stream",
    ext: (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 5) || "jpg",
    changed: false,
  };
  if (!file.type.startsWith("image/") || /gif|svg/i.test(file.type)) return untouched;
  try {
    // imageOrientation keeps phone photos the right way up.
    const img = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, maxEdge / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return untouched;
    ctx.drawImage(img, 0, 0, width, height);
    img.close?.();
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/webp", quality));
    if (!blob || blob.type !== "image/webp" || blob.size >= file.size) return untouched;
    return { blob, type: "image/webp", ext: "webp", changed: true };
  } catch {
    return untouched;
  }
}
