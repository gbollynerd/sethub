/**
 * One icon and colour per kind of thing, shared by Recent activity and
 * Notifications, so the same event looks the same in both places.
 */
export interface Look { icon: string; bg: string; fg: string }

const L = {
  people: { icon: "user-plus", bg: "var(--color-positive-soft)", fg: "var(--color-positive-ink)" },
  birthday: { icon: "cake", bg: "var(--color-pink-soft)", fg: "var(--color-pink-ink)" },
  card: { icon: "heart", bg: "var(--color-pink-soft)", fg: "var(--color-pink-ink)" },
  exco: { icon: "exco", bg: "var(--color-plum-soft)", fg: "var(--color-plum-ink)" },
  vote: { icon: "vote", bg: "var(--color-plum-soft)", fg: "var(--color-plum-ink)" },
  trophy: { icon: "trophy", bg: "var(--color-gold-soft)", fg: "var(--color-gold-ink)" },
  announcement: { icon: "megaphone", bg: "var(--color-caution-soft)", fg: "var(--color-caution-ink)" },
  event: { icon: "calendar", bg: "var(--color-info-soft)", fg: "var(--color-info-ink)" },
  poll: { icon: "poll", bg: "var(--color-brand-soft)", fg: "var(--color-brand-deep)" },
  quiz: { icon: "quiz", bg: "var(--color-brand-soft)", fg: "var(--color-brand-deep)" },
  money: { icon: "wallet", bg: "var(--color-caution-soft)", fg: "var(--color-caution-ink)" },
  paid: { icon: "wallet", bg: "var(--color-positive-soft)", fg: "var(--color-positive-ink)" },
  album: { icon: "photo", bg: "var(--color-info-soft)", fg: "var(--color-info-ink)" },
  file: { icon: "document", bg: "var(--color-surface-2)", fg: "var(--color-ink-2)" },
  link: { icon: "link", bg: "var(--color-surface-2)", fg: "var(--color-ink-2)" },
  chat: { icon: "chat", bg: "var(--color-brand-soft)", fg: "var(--color-brand-deep)" },
  shield: { icon: "shield", bg: "var(--color-positive-soft)", fg: "var(--color-positive-ink)" },
  alert: { icon: "shield", bg: "var(--color-critical-soft)", fg: "var(--color-critical-ink)" },
  school: { icon: "school", bg: "var(--color-brand-soft)", fg: "var(--color-brand-deep)" },
  project: { icon: "project", bg: "var(--color-info-soft)", fg: "var(--color-info-ink)" },
  other: { icon: "sparkle", bg: "var(--color-surface-2)", fg: "var(--color-ink-2)" },
} satisfies Record<string, Look>;

/** For a Recent activity verb ("joined the set", "started a poll"…). */
export function activityLook(verb: string, icon?: string | null): Look {
  const v = verb;
  if (v.includes("birthday")) return L.birthday;
  if (v.startsWith("joined")) return L.people;
  if (v.startsWith("took office")) return L.exco;
  if (v.includes("announcement")) return L.announcement;
  if (v.includes("event")) return L.event;
  if (v.includes("poll")) return L.poll;
  if (v.includes("quiz")) return L.quiz;
  if (v.includes("results")) return L.trophy;
  if (v.includes("nominations") || v.includes("voting")) return L.vote;
  if (v.includes("album")) return L.album;
  if (v.includes("document")) return L.file;
  if (v.includes("link")) return L.link;
  return { ...L.other, icon: icon ?? L.other.icon };
}

/** For a notification kind ("dues.assigned", "quiz.opened"…). */
export function notificationLook(kind: string, icon?: string | null): Look {
  const [area, what = ""] = kind.split(".");
  switch (area) {
    case "birthday": return L.birthday;
    case "card": return L.card;
    case "dues": return L.money;
    case "payment": return what === "confirmed" ? L.paid : L.money;
    case "quiz": return L.quiz;
    case "poll": return L.poll;
    case "exco": return L.exco;
    case "election": return what.includes("result") ? L.trophy : L.vote;
    case "event": return L.event;
    case "announcement": return L.announcement;
    case "group":
    case "membership": return L.people;
    case "resource": return L.file;
    case "school": return L.school;
    case "project": return L.project;
    case "message":
    case "chat":
    case "mention": return L.chat;
    case "set": return what.includes("removed") ? L.alert : L.shield;
    case "platform": return what === "report" ? L.alert : L.shield;
  }
  return { ...L.other, icon: icon ?? L.other.icon };
}
