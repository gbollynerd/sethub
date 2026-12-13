"use client";

import { useEffect, useMemo, useState } from "react";

/** "Closes in 2 h 14 min" — ticks every second in the last hour. */
export function ClosesIn({ at, prefix = "Closes in" }: { at: string; prefix?: string }) {
  const end = useMemo(() => Date.parse(at), [at]);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), end - Date.now() < 3_600_000 ? 1000 : 30_000);
    return () => clearInterval(t);
  }, [end, now]);
  const ms = end - now;
  if (ms <= 0) return <>Closed</>;
  const d = Math.floor(ms / 86_400_000);
  const h = Math.floor((ms % 86_400_000) / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  const s = Math.floor((ms % 60_000) / 1000);
  const text = d ? `${d} d ${h} h` : h ? `${h} h ${m} min` : `${m}:${String(s).padStart(2, "0")}`;
  return <>{prefix} <span className="tabular">{text}</span></>;
}

const COLOURS = ["#0898A0", "#F2B705", "#7A5AF8", "#E5484D", "#30A46C", "#F76B15"];

/** A one-off burst of confetti. Skipped for people who prefer less motion. */
export function Confetti({ pieces = 90 }: { pieces?: number }) {
  const [show, setShow] = useState(true);
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    setReduce(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false);
    const t = setTimeout(() => setShow(false), 3600);
    return () => clearTimeout(t);
  }, []);
  const bits = useMemo(
    () =>
      Array.from({ length: pieces }, (_, i) => ({
        left: Math.random() * 100,
        delay: Math.random() * 0.5,
        dur: 2.2 + Math.random() * 1.3,
        drift: (Math.random() - 0.5) * 160,
        spin: (Math.random() - 0.5) * 900,
        size: 6 + Math.random() * 6,
        colour: COLOURS[i % COLOURS.length],
        round: Math.random() > 0.6,
      })),
    [pieces],
  );
  if (!show || reduce) return null;
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[70] overflow-hidden">
      {bits.map((b, i) => (
        <span
          key={i}
          className="confetti-bit absolute -top-4"
          style={{
            left: `${b.left}%`,
            width: b.size,
            height: b.round ? b.size : b.size * 0.45,
            background: b.colour,
            borderRadius: b.round ? "999px" : "2px",
            animationDelay: `${b.delay}s`,
            animationDuration: `${b.dur}s`,
            ["--drift" as string]: `${b.drift}px`,
            ["--spin" as string]: `${b.spin}deg`,
          }}
        />
      ))}
    </div>
  );
}
