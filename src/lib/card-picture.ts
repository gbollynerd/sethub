"use client";

import { fitSize, readDesign, type CardContext, type CardWords } from "@/lib/card-designs";

const W = 1080;
const H = 1920;

const load = (src: string) =>
  new Promise<HTMLImageElement>((ok, no) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = () => no(new Error("That picture didn't load."));
    i.src = src;
  });

function wrap(ctx: CanvasRenderingContext2D, text: string, max: number) {
  const lines: string[] = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const word of para.split(/\s+/)) {
      const test = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(test).width > max) {
        lines.push(line);
        line = word;
      } else line = test;
    }
    lines.push(line);
  }
  return lines;
}

/** Saves the card, front and message, as a 1080 x 1920 picture: the shape of a WhatsApp status. */
export async function saveCardPicture(o: { design: string; context: CardContext; message: string; from: string; setLabel: string }) {
  const { front, ink } = readDesign(o.design, o.context.occasion);
  const root = getComputedStyle(document.documentElement);
  const fam = (v: string) => root.getPropertyValue(v).trim() || "sans-serif";
  const fonts = { display: fam("--font-display"), body: fam("--font-sans"), hand: fam("--font-hand") };
  // Canvas doesn't wait for fonts, so fetch them (and the letters used) first.
  const letters = o.message + o.from + o.context.first;
  await Promise.all([
    document.fonts.load(`400 40px ${fonts.hand}`, letters), document.fonts.load(`700 40px ${fonts.hand}`, letters),
    document.fonts.load(`700 40px ${fonts.display}`), document.fonts.load(`600 40px ${fonts.body}`),
  ]).catch(() => undefined);
  const art = await load(`/cards/${front.key}.svg`);

  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("This browser can't make the picture.");
  ctx.fillStyle = "#f6f4ec";
  ctx.fillRect(0, 0, W, H);

  const shade = (on: boolean) => {
    ctx.shadowColor = on ? "rgba(27,27,47,0.28)" : "transparent";
    ctx.shadowBlur = on ? 40 : 0;
    ctx.shadowOffsetY = on ? 18 : 0;
  };

  // The front.
  const fw = 720, k = fw / 360, fx = (W - fw) / 2, fy = 96;
  shade(true);
  ctx.fillStyle = front.spine;
  ctx.fillRect(fx, fy, fw, 480 * k);
  shade(false);
  ctx.save();
  ctx.translate(fx, fy);
  ctx.scale(k, k);
  ctx.drawImage(art, 0, 0, 360, 480);
  if (front.tilt) {
    ctx.translate(180, 240);
    ctx.rotate((front.tilt * Math.PI) / 180);
    ctx.translate(-180, -240);
  }
  front.words(o.context).forEach((w: CardWords) => {
    ctx.font = `${w.weight ?? 600} ${fitSize(w)}px ${fonts[w.font ?? "display"]}`;
    ctx.textAlign = w.anchor === "start" ? "left" : "center";
    if ("letterSpacing" in ctx) ctx.letterSpacing = `${w.spacing ?? 0}px`;
    ctx.fillStyle = w.fill;
    ctx.fillText(w.text, w.x, w.y);
  });
  ctx.restore();

  // The page inside.
  const px = 90, py = 1130, pw = W - 180, ph = 620;
  shade(true);
  ctx.fillStyle = "#fffdf6";
  ctx.fillRect(px, py, pw, ph);
  shade(false);
  ctx.fillStyle = front.spine;
  ctx.fillRect(px, py, 22, ph);
  ctx.fillStyle = ink;
  ctx.textAlign = "left";
  let size = 54;
  let lines: string[] = [];
  for (; size > 26; size -= 3) {
    ctx.font = `400 ${size}px ${fonts.hand}`;
    lines = wrap(ctx, o.message, pw - 140);
    if (lines.length * size * 1.42 <= ph - 190) break;
  }
  lines.forEach((l, i) => ctx.fillText(l, px + 76, py + 60 + size + i * size * 1.42));
  ctx.font = `700 50px ${fonts.hand}`;
  ctx.fillText(o.from, px + 76, py + ph - 56, pw - 140);

  ctx.fillStyle = "#5f616b";
  ctx.textAlign = "center";
  ctx.font = `600 30px ${fonts.body}`;
  ctx.fillText(`${o.setLabel} on SetHub`, W / 2, H - 78, W - 160);

  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/png"));
  if (!blob) throw new Error("This browser can't make the picture.");
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${o.context.occasion.replace(/_/g, "-")}-card-${o.context.first.toLowerCase().replace(/[^\p{L}\p{N}-]+/gu, "") || "classmate"}.png`;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
