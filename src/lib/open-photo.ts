/**
 * Opens a photo someone picked, ready to crop. Phones often hand over HEIC
 * ("High efficiency") photos, sometimes named .jpg, which most browsers can't
 * show. The file's own bytes decide what it is, and HEIC is converted on the
 * device. The converter is large, so it only downloads when it is needed.
 */
export const MAX_PHOTO_BYTES = 20 * 1024 * 1024;

/** Its message is safe to show to the member as it is. */
export class PhotoError extends Error {}

export type OpenedPhoto = {
  image: HTMLImageElement;
  /** Object URL behind `image`. Call `close` when finished with it. */
  url: string;
  close: () => void;
};

const HEIC_BRANDS = new Set(["heic", "heix", "heim", "heis", "hevc", "hevx", "hevm", "hevs", "mif1", "msf1"]);

/** HEIC files start with a box: 4 bytes of length, "ftyp", then the brand. */
export function looksLikeHeic(bytes: Uint8Array): boolean {
  const text = (from: number) => String.fromCharCode(...bytes.subarray(from, from + 4));
  return bytes.length >= 12 && text(4) === "ftyp" && HEIC_BRANDS.has(text(8).toLowerCase());
}

async function show(blob: Blob): Promise<OpenedPhoto> {
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    await new Promise<void>((ok, no) => {
      image.onload = () => ok();
      image.onerror = () => no(new Error("undecodable"));
      image.src = url;
    });
    if (!image.naturalWidth || !image.naturalHeight) throw new Error("no size");
    return { image, url, close: () => URL.revokeObjectURL(url) };
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}

export async function openPhoto(file: File, onConverting?: () => void): Promise<OpenedPhoto> {
  if (file.size > MAX_PHOTO_BYTES) throw new PhotoError("That photo is over 20 MB. Choose a smaller one.");

  // Copied into memory: a gallery can withdraw a file after handing it over.
  let bytes: Uint8Array<ArrayBuffer>;
  try {
    bytes = new Uint8Array(await file.arrayBuffer());
  } catch {
    throw new PhotoError("Your phone couldn't read that photo. If it's stored online, download it to your phone first, then try again.");
  }
  if (!bytes.length) {
    throw new PhotoError("That photo is empty. If it's stored online, download it to your phone first, then try again.");
  }

  const blob = new Blob([bytes], { type: file.type });
  try {
    return await show(blob); // Safari can show HEIC itself.
  } catch {
    if (!looksLikeHeic(bytes)) {
      throw new PhotoError("That photo can't be opened; the file may be damaged. Try another one, or take a screenshot of it and use that.");
    }
  }

  onConverting?.();
  let heicTo: (typeof import("heic-to/next"))["heicTo"];
  try {
    ({ heicTo } = await import("heic-to/next"));
  } catch {
    throw new PhotoError("That photo needs converting, but the converter didn't load. Check your connection and try again.");
  }
  try {
    return await show(await heicTo({ blob, type: "image/jpeg", quality: 0.92 }));
  } catch {
    throw new PhotoError("That photo couldn't be converted. Take a screenshot of it and use that instead.");
  }
}
