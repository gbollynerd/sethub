/**
 * Photography used on the public site. Every image is free to use under the
 * Unsplash License (https://unsplash.com/license) — no Unsplash+ images.
 * Served through next/image, so Vercel fetches and caches them server-side
 * and visitors never contact Unsplash directly.
 *
 * To swap a photo, change `id` (the "photo-…" part of the image URL) and the
 * credit. `focus` is the CSS object-position used when cropping.
 */
export interface Photo {
  id: string;
  alt: string;
  by: string;
  handle: string;
  page: string;
  focus?: string;
}

export const PHOTOS = {
  friendsMural: {
    id: "photo-1777670883646-b64af2824259",
    alt: "Four friends laughing together in front of a colourful mural",
    by: "Christian Agbede", handle: "chriscreations__",
    page: "https://unsplash.com/photos/eKFlLghqrXg",
    focus: "50% 35%",
  },
  duesNaira: {
    id: "photo-1678693362793-e2fffac536d0",
    alt: "A hand holding a fan of Nigerian 1,000 naira notes",
    by: "Sunday Abegunde", handle: "speakingpen",
    page: "https://unsplash.com/photos/C8N-j4ZmZBU",
    focus: "45% 50%",
  },
  graduates: {
    id: "photo-1692883702706-a50fc21da44f",
    alt: "Two young African graduates in green gowns walking to their graduation ceremony",
    by: "Raymond Owusu-Afriyie", handle: "raystudiosgh",
    page: "https://unsplash.com/photos/PCYPAmfyvvs",
    focus: "50% 30%",
  },
  birthdayCake: {
    id: "photo-1639304952143-32c399b22a53",
    alt: "A young woman smiling up at a bunch of pink and peach balloons",
    by: "Nqobile Vundla", handle: "nqoe",
    page: "https://unsplash.com/photos/jPoeWCZPI80",
    focus: "50% 40%",
  },
  picnic: {
    id: "photo-1589483232748-515c025575bc",
    alt: "Four young men laughing together over a phone",
    by: "Siviwe Kapteyn", handle: "kaps_snaps",
    page: "https://unsplash.com/photos/tCvDVszXdHE",
    focus: "50% 45%",
  },
  contactDesk: {
    id: "photo-1499750310107-5fef28a66643",
    alt: "A laptop, a mug, a notebook and a phone on a wooden desk",
    by: "Andrew Neel", handle: "andrewtneel",
    page: "https://unsplash.com/photos/cckf4TsHAuw",
    focus: "50% 50%",
  },
  dancing: {
    id: "photo-1791958901731-01b83723f77d",
    alt: "Young women cheering and laughing together at a lively celebration",
    by: "Dwayne Joe", handle: "spliff_dj_joe",
    page: "https://unsplash.com/photos/17Ldl9CE6zA",
    focus: "50% 45%",
  },
  classmates: {
    id: "photo-1787779335456-d8a0952db24e",
    alt: "Two friends in traditional attire hugging and laughing on a street in Lagos",
    by: "Ben Iwara", handle: "1hundredimages",
    page: "https://unsplash.com/photos/mtxAknmiGBg",
    focus: "50% 30%",
  },
  messagingPhone: {
    id: "photo-1554672408-17407e0322ce",
    alt: "Hands holding a phone with a message thread open",
    by: "charlesdeluvio", handle: "charlesdeluvio",
    page: "https://unsplash.com/photos/Dilfan21P8o",
    focus: "55% 55%",
  },
} satisfies Record<string, Photo>;

export type PhotoKey = keyof typeof PHOTOS;

/** High-resolution source; next/image resizes it per device and screen density. */
export function photoSrc(p: Photo, width = 3840) {
  return `https://images.unsplash.com/${p.id}?auto=format&fit=crop&w=${width}&q=85`;
}
