"use client";

import { useEffect, useState } from "react";

/**
 * SetHub admin only: what this phone reports about its screen, to diagnose
 * layout problems in the installed app (e.g. a strip of page showing under
 * the tab bar). Open it inside the installed app and screenshot it.
 */
export function DeviceCheck() {
  const [rows, setRows] = useState<Array<[string, string]>>([]);
  const [marker, setMarker] = useState(false);

  useEffect(() => {
    const probe = document.createElement("div");
    probe.style.cssText =
      "position:fixed;visibility:hidden;pointer-events:none;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom);padding-left:env(safe-area-inset-left);padding-right:env(safe-area-inset-right)";
    document.body.appendChild(probe);
    const read = () => {
      const cs = getComputedStyle(probe);
      const vv = window.visualViewport;
      const nav = navigator as Navigator & { standalone?: boolean };
      const standalone = window.matchMedia("(display-mode: standalone)").matches || nav.standalone === true;
      const ios = navigator.userAgent.match(/OS (\d+)_(\d+)/);
      setRows([
        ["Installed app", standalone ? "yes" : "no"],
        ["iOS", ios ? `${ios[1]}.${ios[2]}` : "—"],
        ["Screen", `${screen.width} × ${screen.height}`],
        ["Window inner height", String(window.innerHeight)],
        ["Document height", String(document.documentElement.clientHeight)],
        ["Visible height", vv ? `${Math.round(vv.height)} (offset ${Math.round(vv.offsetTop)})` : "—"],
        ["Safe area top / bottom", `${cs.paddingTop} / ${cs.paddingBottom}`],
        ["Gap below window", String(screen.height - window.innerHeight)],
        ["Scroll", String(Math.round(window.scrollY))],
        ["Tab bar correction", getComputedStyle(document.documentElement).getPropertyValue("--vv-stuck").trim() || "0px"],
        ["Pixel ratio", String(window.devicePixelRatio)],
      ]);
    };
    read();
    const t = window.setInterval(read, 1000);
    return () => {
      window.clearInterval(t);
      probe.remove();
    };
  }, []);

  return (
    <section aria-label="This device" className="card mx-auto my-6 max-w-[76rem] p-5">
      <h2 className="font-display text-base font-semibold">This device</h2>
      <p className="mt-1 text-sm text-[var(--color-muted)]">
        For fixing layout problems on phones. Open this in the installed app and take a screenshot.
      </p>
      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-[var(--color-muted)]">{k}</dt>
            <dd className="tabular font-medium">{v}</dd>
          </div>
        ))}
      </dl>
      <button type="button" onClick={() => setMarker((m) => !m)} className="btn btn-soft btn-sm mt-4">
        {marker ? "Hide" : "Show"} bottom-edge marker
      </button>
      {marker ? (
        <div aria-hidden="true" className="pointer-events-none fixed inset-x-0 z-[60] h-6 bg-[#d6336c]" style={{ bottom: "calc(-1 * var(--vv-stuck, 0px))" }}>
          <span className="block text-center text-[0.65rem] font-bold leading-6 text-white">corrected bottom edge</span>
        </div>
      ) : null}
    </section>
  );
}
