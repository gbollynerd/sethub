import { ImageResponse } from "next/og";
import { loadShareAssets, SHARE_SIZE, ShareCard, twoLines } from "@/app/og/share-card";
import { getInvitePreview } from "./preview";

/**
 * The card WhatsApp, iMessage and social apps show when an invite link is
 * shared: the set's name, its school and the class year on the teal panel
 * (brand book: OGShareImage, invite variant). Only what the invite page
 * already shows to anyone with the link; never members' names.
 */
export const alt = "You’re invited to your set on SetHub";
export const size = SHARE_SIZE;
export const contentType = "image/png";
export const revalidate = 3600;

export default async function InviteImage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const [{ lockup, fonts }, invite] = await Promise.all([loadShareAssets(), getInvitePreview(token)]);

  const card =
    invite && invite.is_valid ? (
      <ShareCard
        lockup={lockup}
        eyebrow={invite.department_name ? `You’re invited · ${invite.department_name}` : "You’re invited"}
        headline={twoLines(invite.set_name)}
        context={`${invite.institution_name}${invite.member_count > 1 ? ` · ${invite.member_count} classmates already in` : ""}`}
        year={String(invite.graduation_year).slice(-2)}
      />
    ) : (
      <ShareCard
        lockup={lockup}
        eyebrow="You’re invited"
        headline={["Your set,", "all in one place."]}
        context="Join your classmates on SetHub."
      />
    );

  return new ImageResponse(card, { ...SHARE_SIZE, fonts });
}
