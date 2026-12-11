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
  phonesLagos: {
    id: "photo-1644043350898-2f4ff1e17912",
    alt: "A young man and woman in Lagos smiling at each other while using their phones",
    by: "Francis Odeyemi", handle: "cutinamoment",
    page: "https://unsplash.com/photos/O8SpYxOFnK8",
    focus: "50% 40%",
  },
  graduates: {
    id: "photo-1692883702706-a50fc21da44f",
    alt: "Two young African graduates in green gowns walking to their graduation ceremony",
    by: "Raymond Owusu-Afriyie", handle: "raystudiosgh",
    page: "https://unsplash.com/photos/PCYPAmfyvvs",
    focus: "50% 30%",
  },
  phoneLaugh: {
    id: "photo-1634313945702-56a8073970bf",
    alt: "A man in Nigeria laughing with delight at something on his phone",
    by: "Oyemike Princewill", handle: "supaslim",
    page: "https://unsplash.com/photos/N9fGkZBXNvY",
    focus: "50% 30%",
  },
  picnic: {
    id: "photo-1625283518288-00362afc8663",
    alt: "Friends laughing together on a picnic blanket",
    by: "Simi Iluyomade", handle: "simisola",
    page: "https://unsplash.com/photos/tvbxqXI5mmo",
    focus: "50% 45%",
  },
  meeting: {
    id: "photo-1758873269317-51888e824b28",
    alt: "A team laughing and high-fiving around a table during a meeting",
    by: "Vitaly Gariev", handle: "silverkblack",
    page: "https://unsplash.com/photos/oiqFyLx_KDU",
    focus: "50% 50%",
  },
  dancing: {
    id: "photo-1714972383523-7c636d2f0e9b",
    alt: "Friends dancing together at a celebration",
    by: "Wesley Tingey", handle: "wesleyphotography",
    page: "https://unsplash.com/photos/9INtcavGkko",
    focus: "50% 40%",
  },
  portraitGlasses: {
    id: "photo-1633379335896-c2a6813cb9e5",
    alt: "Portrait of a smiling man with a beard and glasses",
    by: "Chuxie Daniels", handle: "chuxiedaniels",
    page: "https://unsplash.com/photos/Q_OZvYusj0w",
    focus: "50% 30%",
  },
  portraitSmile: {
    id: "photo-1693070503207-6ad6bf8b9a00",
    alt: "Portrait of a man smiling warmly with his arms folded",
    by: "Michael Mike", handle: "miketrump1",
    page: "https://unsplash.com/photos/EaDzMQ457Ys",
    focus: "50% 25%",
  },
} satisfies Record<string, Photo>;

export type PhotoKey = keyof typeof PHOTOS;

/** High-resolution source; next/image resizes it per device and screen density. */
export function photoSrc(p: Photo, width = 3840) {
  return `https://images.unsplash.com/${p.id}?auto=format&fit=crop&w=${width}&q=85`;
}
