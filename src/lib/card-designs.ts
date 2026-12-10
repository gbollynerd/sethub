/** Greeting-card designs and occasions shared by the studio, wall and artwork export. */

export interface CardDesign {
  key: string;
  name: string;
  /** CSS background for the on-screen card */
  css: string;
  /** Gradient stops for the downloadable artwork */
  stops: [string, string];
  ink: string;
  accent: string;
  motif: string;
}

export const CARD_DESIGNS: CardDesign[] = [
  { key: "confetti", name: "Confetti", css: "linear-gradient(135deg,#0898A0,#05545a)", stops: ["#0898A0", "#05545a"], ink: "#ffffff", accent: "#F0C875", motif: "🎉" },
  { key: "balloons", name: "Balloons", css: "linear-gradient(160deg,#ff8a7a,#e0457b)", stops: ["#ff8a7a", "#e0457b"], ink: "#ffffff", accent: "#fff3b0", motif: "🎈" },
  { key: "cake", name: "Cake", css: "linear-gradient(160deg,#fff4e6,#ffd9b3)", stops: ["#fff4e6", "#ffd9b3"], ink: "#5a2d0c", accent: "#e0457b", motif: "🎂" },
  { key: "gold", name: "Gold", css: "linear-gradient(140deg,#1B1B2F,#3c3a56)", stops: ["#1B1B2F", "#3c3a56"], ink: "#F6E7B8", accent: "#F0C875", motif: "✨" },
  { key: "adire", name: "Adire", css: "repeating-linear-gradient(45deg,#1d3f8a 0 14px,#24499e 14px 28px)", stops: ["#1d3f8a", "#24499e"], ink: "#ffffff", accent: "#bcd3ff", motif: "🌀" },
  { key: "sunset", name: "Sunset", css: "linear-gradient(170deg,#ffb347,#ff5f6d)", stops: ["#ffb347", "#ff5f6d"], ink: "#ffffff", accent: "#fff1c1", motif: "🌅" },
  { key: "bloom", name: "Bloom", css: "linear-gradient(150deg,#f3e8ff,#d8b4fe)", stops: ["#f3e8ff", "#d8b4fe"], ink: "#3b0764", accent: "#9333ea", motif: "🌸" },
  { key: "trophy", name: "Trophy", css: "linear-gradient(150deg,#0f9d74,#065f46)", stops: ["#0f9d74", "#065f46"], ink: "#ffffff", accent: "#F0C875", motif: "🏆" },
];

export const OCCASIONS = [
  { key: "birthday", label: "Birthday", headline: "Happy Birthday", design: "confetti" },
  { key: "congratulations", label: "Congratulations", headline: "Congratulations", design: "trophy" },
  { key: "welcome", label: "Welcome", headline: "Welcome", design: "sunset" },
  { key: "thank_you", label: "Thank you", headline: "Thank You", design: "bloom" },
  { key: "get_well", label: "Get well soon", headline: "Get Well Soon", design: "bloom" },
  { key: "anniversary", label: "Anniversary", headline: "Happy Anniversary", design: "gold" },
  { key: "other", label: "Just because", headline: "Thinking of You", design: "adire" },
] as const;

export type OccasionKey = (typeof OCCASIONS)[number]["key"];

export const SUGGESTED: Record<string, string[]> = {
  birthday: [
    "Happy birthday, {first}! Wishing you good health, joy and many more years. 🎂",
    "Cheers to another year, {first}! Proud to be your classmate.",
    "Happy birthday, {first}! May this new year bring you everything you've been praying for.",
  ],
  congratulations: ["Congratulations, {first}! So well deserved. 🎉", "Big congrats, {first}! The whole set is proud of you."],
  welcome: ["Welcome to the set, {first}! So glad you're here."],
  thank_you: ["Thank you, {first}, for everything you do for the set."],
  get_well: ["Get well soon, {first}. We're thinking of you and praying for a quick recovery."],
  anniversary: ["Happy anniversary, {first}! Wishing you many more years of love and laughter."],
  other: ["Thinking of you, {first}! Hope you're doing well."],
};

export const designFor = (key: string) => CARD_DESIGNS.find((d) => d.key === key) ?? CARD_DESIGNS[0];
export const occasionFor = (key: string) => OCCASIONS.find((o) => o.key === key) ?? OCCASIONS[0];
