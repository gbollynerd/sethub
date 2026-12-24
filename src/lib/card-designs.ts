/**
 * Greeting cards: occasions, card fronts and suggested messages, shared by the
 * studio, the wall, the viewer and the picture people save.
 *
 * A front is a drawing (public/cards/<key>.svg, no words in it) plus the words
 * printed over it. Keeping the words here means one drawing serves several
 * occasions, carries the person's name and set year, and looks the same on
 * screen and in the saved picture.
 */

export interface CardContext {
  /** Recipient's first name. */
  first: string;
  /** The set's graduation year. */
  year?: number | null;
  occasion: OccasionKey;
}

/** Words on a card, placed in the drawing's own units (360 x 480). */
export interface CardWords {
  x: number;
  y: number;
  size: number;
  text: string;
  fill: string;
  weight?: number;
  font?: "display" | "body" | "hand";
  anchor?: "start" | "middle";
  spacing?: number;
  /** Longest it may run; the type shrinks to fit. */
  max?: number;
}

export interface CardFrontDesign {
  key: string;
  name: string;
  /** One line under the card in the studio. */
  about: string;
  /** Edge of the inside page. */
  spine: string;
  /** Degrees the words lean, about the centre, to match a tilted drawing. */
  tilt?: number;
  words: (c: CardContext) => CardWords[];
}

const INK = "#1b1b2f";
const PEN = "#1b2f6b";
const CREAM = "#f6f4ec";

export const OCCASIONS = [
  { key: "birthday", label: "Birthday", lines: ["Happy", "birthday"] },
  { key: "congratulations", label: "Congratulations", lines: ["Well", "done"] },
  { key: "welcome", label: "Welcome", lines: ["Welcome", "home"] },
  { key: "thank_you", label: "Thank you", lines: ["Thank", "you"] },
  { key: "get_well", label: "Get well soon", lines: ["Get well", "soon"] },
  { key: "anniversary", label: "Anniversary", lines: ["Happy", "anniversary"] },
  { key: "other", label: "Just because", lines: ["Thinking", "of you"] },
] as const;

export type OccasionKey = (typeof OCCASIONS)[number]["key"];

export const occasionFor = (key: string) => OCCASIONS.find((o) => o.key === key) ?? OCCASIONS[OCCASIONS.length - 1];

const linesOf = (c: CardContext) => occasionFor(c.occasion).lines;
const shortYear = (y?: number | null) => (y ? String(y).slice(-2) : "");

/** What is painted on the danfo's bumper. */
const BUMPER: Partial<Record<OccasionKey, string>> = {
  birthday: "More life. More grace.",
  congratulations: "We move.",
  welcome: "Enter with your change.",
};

export const CARD_FRONTS: Record<string, CardFrontDesign> = {
  adire: {
    key: "adire", name: "Adire", about: "Patterns from Yoruba indigo cloth.", spine: "#1d2b64",
    words: (c) => linesOf(c).map((text, i) => ({ x: 180, y: 291 + i * 46, size: 45, weight: 700, spacing: -1, fill: "#dbe4f6", max: 320, text })),
  },
  candles: {
    key: "candles", name: "Make a wish", about: "Nine candles and a proper cake.", spine: "#d8344f",
    words: () => [
      { x: 180, y: 425, size: 46, weight: 700, spacing: -1.2, fill: INK, text: "Make a wish" },
      { x: 180, y: 454, size: 16, weight: 500, fill: INK, text: "Happy birthday" },
    ],
  },
  "exercise-book": {
    key: "exercise-book", name: "Exercise book", about: "Named and covered, ready for first period.", spine: "#234a7c",
    words: (c) => [
      { x: 197, y: 66, size: 19, spacing: 3.5, fill: CREAM, text: "EXERCISE BOOK" },
      { x: 88, y: 149, size: 12, font: "body", anchor: "start", fill: "#3c3a56", text: "Name" },
      { x: 88, y: 203, size: 12, font: "body", anchor: "start", fill: "#3c3a56", text: "Class" },
      { x: 88, y: 257, size: 12, font: "body", anchor: "start", fill: "#3c3a56", text: "Subject" },
      { x: 134, y: 148, size: 23, font: "hand", weight: 400, anchor: "start", fill: PEN, max: 172, text: c.first },
      { x: 134, y: 202, size: 22, font: "hand", weight: 400, anchor: "start", fill: PEN, max: 172, text: c.year ? `${c.year}, for life` : "Ours, for life" },
      { x: 150, y: 256, size: 22, font: "hand", weight: 700, anchor: "start", fill: PEN, max: 156, text: linesOf(c).join(" ") },
      ...(c.year ? [{ x: 197, y: 436, size: 124, weight: 700, spacing: -5, fill: "#f2c14e", text: `\u2019${shortYear(c.year)}` }] : []),
    ],
  },
  "report-sheet": {
    key: "report-sheet", name: "Report sheet", about: "A1 in everything that matters.", spine: "#7a2233", tilt: -2.2,
    words: (c) => [
      { x: 180, y: 78, size: 23, weight: 700, fill: INK, text: "Report sheet" },
      { x: 180, y: 99, size: 12, weight: 400, font: "body", fill: "#5f616b", max: 262, text: `${c.first}. Position in class: 1st` },
      { x: 58, y: 141, size: 12, font: "body", anchor: "start", fill: "#fbf7ea", text: "Subject" },
      { x: 290, y: 141, size: 12, font: "body", fill: "#fbf7ea", text: "Grade" },
      ...["Showing up", "Hard work", "Not giving up", "Making the set proud"].flatMap((text, i): CardWords[] => [
        { x: 58, y: 172 + i * 34, size: 14.5, font: "body", anchor: "start", fill: INK, text },
        { x: 290 + [-1, 2, -2, 1][i], y: 175 + i * 34, size: 23, weight: 700, font: "hand", fill: "#1b3f8f", text: "A1" },
      ]),
      { x: 48, y: 316, size: 12, font: "body", anchor: "start", fill: "#5f616b", text: "Class teacher\u2019s remark" },
      { x: 50, y: 356, size: 33, weight: 700, font: "hand", anchor: "start", fill: "#c3262f", text: "Excellent." },
      { x: 50, y: 392, size: 24, weight: 700, font: "hand", anchor: "start", fill: "#c3262f", text: "Congratulations" },
    ],
  },
  "aso-oke": {
    key: "aso-oke", name: "Aso oke", about: "Woven in wine, gold and green.", spine: "#6a1b34",
    words: (c) => linesOf(c).map((text, i) => ({ x: 180, y: 234 + i * 40, size: 38, weight: 700, spacing: -1, fill: "#6a1b34", max: 246, text })),
  },
  hibiscus: {
    key: "hibiscus", name: "Hibiscus", about: "The one by the school gate.", spine: "#d42a48",
    words: (c) => [{ x: 28, y: 452, size: 66, weight: 700, spacing: -2.2, anchor: "start", fill: INK, max: 304, text: linesOf(c).join(" ") }],
  },
  "pepper-soup": {
    key: "pepper-soup", name: "Pepper soup", about: "The only medicine that works.", spine: "#234a9c",
    words: () => [
      { x: 28, y: 72, size: 48, weight: 700, spacing: -1.6, anchor: "start", fill: INK, text: "Get well" },
      { x: 28, y: 118, size: 48, weight: 700, spacing: -1.6, anchor: "start", fill: INK, text: "soon" },
      { x: 180, y: 466, size: 15, fill: INK, text: "Pepper soup is on the way." },
    ],
  },
  danfo: {
    key: "danfo", name: "Danfo", about: "Read the back of the bus.", spine: "#17171f",
    words: (c) => [
      ...linesOf(c).map((text, i) => ({ x: 180, y: 262 + i * 46, size: 45, weight: 700, spacing: -1.2, fill: "#17171f", max: 280, text })),
      { x: 180, y: 391, size: 20, weight: 700, spacing: 1, fill: "#17171f", text: `SET ${shortYear(c.year) || "UP"}` },
      { x: 180, y: 432.5, size: 12.5, font: "body", fill: "#f4b81c", text: BUMPER[c.occasion] ?? "No shaking. We dey for you." },
    ],
  },
};

/** Fronts offered for each occasion; the first is the default. */
export const FRONTS_FOR: Record<OccasionKey, string[]> = {
  birthday: ["adire", "candles", "aso-oke", "hibiscus", "danfo"],
  congratulations: ["report-sheet", "aso-oke", "danfo", "adire"],
  welcome: ["exercise-book", "danfo", "hibiscus", "adire"],
  thank_you: ["hibiscus", "adire", "aso-oke"],
  get_well: ["pepper-soup", "hibiscus"],
  anniversary: ["aso-oke", "hibiscus", "adire"],
  other: ["danfo", "hibiscus", "adire"],
};

/** Pens. Each is at least 5:1 on the page. */
export const INKS = [
  { key: "blue", label: "Blue", color: PEN },
  { key: "black", label: "Black", color: INK },
  { key: "red", label: "Red", color: "#b3222b" },
  { key: "green", label: "Green", color: "#1f6b4a" },
] as const;

/** greeting_cards.design holds the front and, unless it's blue, the pen: "adire" or "adire.red". */
export const designValue = (front: string, ink: string) => (ink === INKS[0].key ? front : `${front}.${ink}`);

/**
 * The front and pen of a saved card. Cards sent before December 2026 name
 * designs that no longer exist (confetti, trophy…): they get their occasion's
 * own front.
 */
export function readDesign(design: string, occasion: string): { front: CardFrontDesign; ink: string } {
  const [key, pen] = design.split(".");
  const offered = FRONTS_FOR[occasionFor(occasion).key];
  return {
    front: CARD_FRONTS[offered.includes(key) ? key : offered[0]],
    ink: (INKS.find((i) => i.key === pen) ?? INKS[0]).color,
  };
}

/** Type size that keeps the words inside `max`, from average letter widths. */
export function fitSize(w: CardWords) {
  if (!w.max) return w.size;
  const per = w.font === "hand" ? 0.5 : 0.56;
  return Math.min(w.size, w.max / (Math.max(1, w.text.length) * per));
}

export const SUGGESTED: Record<OccasionKey, string[]> = {
  birthday: [
    "Happy birthday, {first}. Good health, joy and many more years.",
    "Another year, {first}, and still one of the good ones. Proud to be your classmate.",
    "More life, {first}. May this year answer what you've been praying for.",
  ],
  congratulations: ["You earned this one, {first}. Well done.", "Big congrats, {first}. The whole set is proud of you."],
  welcome: ["Good to have you back, {first}. Your seat was still here.", "Welcome to the set, {first}. So glad you're here."],
  thank_you: ["Thank you, {first}, for everything you do for the set.", "You didn't have to, {first}, but you did. Thank you."],
  get_well: ["Rest well, {first}. We're praying for a quick recovery.", "Get well soon, {first}. The set isn't the same without you."],
  anniversary: ["Happy anniversary, {first}. Many more years of love and laughter."],
  other: ["You crossed my mind today, {first}. Hope you're well.", "No reason, {first}. Just checking on my classmate."],
};

/** The words printed on a front, for screen readers. */
export function frontText(front: string, context: CardContext): string {
  return CARD_FRONTS[front].words(context).map((w) => w.text).join(" ");
}
