// Responsive checks for SetHub's lists, banners and the card wall.
//
// Runs against the layout lab (/lab/layouts), which renders the real
// components with long titles, long messages and many cards.
//
//   LAYOUT_LAB=1 npm run build && LAYOUT_LAB=1 npm start   (in one terminal)
//   npm run test:responsive                                (in another)
//
// BASE_URL defaults to http://localhost:3000. CHROME_PATH can point at a
// Chrome or Chromium binary if Playwright's own browser isn't installed.
// Screenshots go to ./responsive-shots.

import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const WIDTHS = [320, 375, 414, 768, 1280];
const OUT = "responsive-shots";
mkdirSync(OUT, { recursive: true });

const failures = [];
const passes = [];
const check = (width, name, ok, detail = "") => {
  (ok ? passes : failures).push(`${width}px  ${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
};

const browser = await chromium.launch(
  process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {},
);

for (const width of WIDTHS) {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  await page.goto(`${BASE}/lab/layouts`, { waitUntil: "networkidle" });
  await page.evaluate(() => localStorage.removeItem("sh-cardwall-lab"));
  await page.reload({ waitUntil: "networkidle" });
  // Dismiss the cookie notice so it doesn't cover the screenshots.
  const necessary = page.getByRole("button", { name: "Necessary only" });
  if (await necessary.isVisible().catch(() => false)) await necessary.click();

  // 1. Nothing runs off the side of the screen.
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check(width, "no sideways scrolling", overflow <= 1, `${overflow}px too wide`);

  // 2. No text squeezed into a thin column (a few letters per line).
  const squeezed = await page.evaluate(() =>
    [...document.querySelectorAll("main p, main span, main h1, main h2, main h3, main a")]
      .filter((el) => {
        const t = (el.innerText || "").trim();
        const r = el.getBoundingClientRect();
        const line = parseFloat(getComputedStyle(el).lineHeight) || 20;
        return t.length > 12 && r.width > 0 && r.width < 90 && r.height > line * 3.5;
      })
      .map((el) => `"${el.innerText.trim().slice(0, 30)}" ${Math.round(el.getBoundingClientRect().width)}px wide`),
  );
  check(width, "no squeezed text", squeezed.length === 0, squeezed.slice(0, 3).join("; "));

  // 3. Poll questions get most of the row.
  const pollWidth = await page.evaluate(() => {
    const q = document.querySelector('[data-testid="polls"] li a span.block');
    return q ? q.getBoundingClientRect().width / q.closest("li").getBoundingClientRect().width : 0;
  });
  check(width, "poll question uses most of the row", pollWidth >= (width < 640 ? 0.6 : 0.45), `${Math.round(pollWidth * 100)}%`);

  // 4. Stat tile labels never split a word.
  const split = await page.evaluate(() =>
    [...document.querySelectorAll('[data-testid="stats"] p.uppercase')].filter((p) => {
      const words = p.innerText.trim().split(/\s+/);
      const range = document.createRange();
      return words.some((w) => {
        const i = p.innerText.indexOf(w);
        const node = p.firstChild;
        if (!node || node.nodeType !== 3) return false;
        range.setStart(node, i);
        range.setEnd(node, i + w.length);
        return range.getClientRects().length > 1 && !getComputedStyle(p).hyphens.includes("auto");
      });
    }).length,
  );
  check(width, "stat labels keep whole words", split === 0, `${split} split`);

  // 5. Card wall: latest few first, then Show all, then fold away.
  const visibleCards = () => page.locator('[data-testid="wall-card"]:visible').count();
  const expected = width < 640 ? 3 : 6;
  check(width, `card wall shows ${expected} cards at first`, (await visibleCards()) === expected, `${await visibleCards()} shown`);
  await page.getByTestId("wall-show-all").click();
  check(width, "Show all reveals all 14 cards", (await visibleCards()) === 14, `${await visibleCards()} shown`);
  await page.getByRole("button", { name: "Hide" }).click();
  check(width, "Hide folds the wall away", (await visibleCards()) === 0);
  await page.getByRole("button", { name: /Show cards/ }).click();

  // 6. Card signature appears once (inside the card), not again underneath.
  const sigCount = await page.evaluate(() => {
    const li = document.querySelector('[data-testid="wall-card"]');
    return (li.innerText.match(/Damilare Idowu/g) || []).length;
  });
  check(width, "sender's name shown once per card", sigCount === 1, `${sigCount} times`);

  // 7. Long card messages are cut with Read more.
  const readMore = await page.getByRole("button", { name: "Read more" }).count();
  check(width, "long messages get Read more", readMore > 0, `${readMore} buttons`);

  await page.screenshot({ path: `${OUT}/lab-${width}.png`, fullPage: true });

  // 8. Joining: department, house and hostel pickers fit and are labelled.
  const join = await page.evaluate(() => {
    const box = document.querySelector('[data-testid="join"]').getBoundingClientRect();
    const selects = [...document.querySelectorAll('[data-testid="join"] select')];
    return {
      count: selects.length,
      outside: selects.filter((s) => s.getBoundingClientRect().right > box.right + 1).length,
      labels: selects.map((s) => document.querySelector(`label[for="${s.id}"]`)?.innerText.trim()),
    };
  });
  check(width, "join form requires department, house and hostel", join.count === 3 && join.labels.join() === "Department *,House *,Hostel *", join.labels.join(", "));
  check(width, "join pickers fit the card", join.outside === 0, `${join.outside} too wide`);
  await page.locator('[data-testid="join"] button').click();
  const asked = await page
    .getByText("Choose your department.")
    .waitFor({ timeout: 3000 })
    .then(() => true, () => false);
  check(width, "department required before joining", asked);

  // 9. Profile page settings: section rows, cover swatches and selects fit.
  const ps = await page.evaluate(() => {
    const box = document.querySelector('[data-testid="profile-settings"]').getBoundingClientRect();
    const els = [...document.querySelectorAll('[data-testid="profile-settings"] select, [data-testid="profile-settings"] button, [data-testid="section-row"]')];
    return { rows: document.querySelectorAll('[data-testid="section-row"]').length, outside: els.filter((e) => e.getBoundingClientRect().right > box.right + 1).length };
  });
  check(width, "profile settings list 5 sections", ps.rows === 5, `${ps.rows} rows`);
  check(width, "profile settings fit the card", ps.outside === 0, `${ps.outside} too wide`);
  await page.getByRole("button", { name: "Move Cards & wishes down" }).click();
  const firstRow = await page.locator('[data-testid="section-row"]').first().innerText();
  check(width, "section order can change", firstRow.includes("At school"), firstRow.trim());

  // 10. Card studio: every occasion visible without sideways scrolling.
  await page.getByRole("button", { name: "Send a card" }).click();
  const dialog = page.getByRole("dialog", { name: "Card studio" });
  await dialog.waitFor();
  const hiddenOccasions = await dialog.evaluate((d) => {
    const box = d.querySelector(".sheet-up").getBoundingClientRect();
    return [...d.querySelectorAll('[aria-label="Occasion"] button')]
      .filter((b) => {
        const r = b.getBoundingClientRect();
        return r.left < box.left - 1 || r.right > box.right + 1;
      })
      .map((b) => b.innerText);
  });
  check(width, "all card occasions visible", hiddenOccasions.length === 0, hiddenOccasions.join(", "));
  await page.screenshot({ path: `${OUT}/studio-${width}.png` });

  await page.close();
}

await browser.close();
console.log(passes.join("\n"));
if (failures.length) {
  console.log(`\n${failures.length} failed:\n${failures.join("\n")}`);
  process.exit(1);
}
console.log(`\nAll ${passes.length} checks passed.`);
