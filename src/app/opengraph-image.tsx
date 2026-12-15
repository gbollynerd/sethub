import { ImageResponse } from "next/og";
import { loadShareAssets, SHARE_SIZE, ShareCard } from "./og/share-card";

/** The default share image for every page without its own (brand book: OGShareImage). */
export const alt = "SetHub — Your set, all in one place";
export const size = SHARE_SIZE;
export const contentType = "image/png";

export default async function OpengraphImage() {
  const { lockup, fonts } = await loadShareAssets();
  return new ImageResponse(
    (
      <ShareCard
        lockup={lockup}
        eyebrow="Members · dues · EXCO · reunions"
        headline={["Your set,", "all in one place."]}
        context="Secondary schools · universities · polytechnics"
      />
    ),
    { ...SHARE_SIZE, fonts },
  );
}
