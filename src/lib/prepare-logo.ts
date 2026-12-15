/**
 * Square-crops and shrinks a logo to 256px WebP (keeps transparency). Logos
 * show at 52px at most and load on every page, so small files matter most.
 */
export async function prepareLogo(file: File): Promise<Blob> {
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

