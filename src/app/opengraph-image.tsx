import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

/**
 * The default 1200 × 630 share image, built to the SetHub brand identity's
 * OGShareImage spec: cream ground, horizontal lock-up top left, a brand-strong
 * eyebrow, one Outfit headline (two lines at most), a line of context, and a
 * teal panel on the right with the seal cropped off the corner.
 */
export const alt = "SetHub — Your set, all in one place";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const SEAL =
  "M46 24A22 22 0 1 1 2 24A22 22 0 1 1 46 24ZM12 16A5 5 0 0 1 17 11H20V20H36V32A5 5 0 0 1 31 37H28V28H12ZM29.5 11H34.5A1.5 1.5 0 0 1 36 12.5V16H28V12.5A1.5 1.5 0 0 1 29.5 11ZM12 32H20V35.5A1.5 1.5 0 0 1 18.5 37H13.5A1.5 1.5 0 0 1 12 35.5Z";

const svg = (body: string, viewBox: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">${body}</svg>`)}`;

export default async function OpengraphImage() {
  const dir = join(process.cwd(), "src/app/og");
  const [outfit, jakarta500, jakarta600, lockup] = await Promise.all([
    readFile(join(dir, "outfit-600.woff")),
    readFile(join(dir, "jakarta-500.woff")),
    readFile(join(dir, "jakarta-600.woff")),
    readFile(join(dir, "lockup-cream-bg.svg"), "utf8"),
  ]);

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#F6F4EC" }}>
        <div style={{ flex: 1, display: "flex", flexDirection: "column", padding: "64px 72px" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`data:image/svg+xml;utf8,${encodeURIComponent(lockup)}`} width={239} height={55} alt="" />
          <div style={{ flex: 1 }} />
          <div style={{ fontFamily: "Jakarta", fontWeight: 600, fontSize: 22, color: "#077279" }}>
            Members · dues · EXCO · reunions
          </div>
          {/* Two explicit lines: the renderer mis-spaces words when it wraps a tracked line. */}
          <div
            style={{
              marginTop: 14,
              display: "flex",
              flexDirection: "column",
              fontFamily: "Outfit",
              fontWeight: 600,
              fontSize: 68,
              lineHeight: 1.03,
              letterSpacing: -1.4,
              color: "#1B1B2F",
            }}
          >
            <span>Your set,</span>
            <span>all in one place.</span>
          </div>
          <div style={{ marginTop: 26, fontFamily: "Jakarta", fontWeight: 500, fontSize: 22, color: "#5F616B" }}>
            Secondary schools · universities · polytechnics
          </div>
        </div>
        <div style={{ width: 380, height: "100%", display: "flex", position: "relative", overflow: "hidden", background: "#0898A0" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={svg(`<path d="${SEAL}" fill="#F6F4EC" fill-rule="evenodd"/>`, "2 2 44 44")}
            width={520}
            height={520}
            alt=""
            style={{ position: "absolute", top: -170, left: 40 }}
          />
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: "Outfit", data: outfit, weight: 600, style: "normal" },
        { name: "Jakarta", data: jakarta500, weight: 500, style: "normal" },
        { name: "Jakarta", data: jakarta600, weight: 600, style: "normal" },
      ],
    },
  );
}
