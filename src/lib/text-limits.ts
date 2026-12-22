/** The most characters each kind of text can hold. One list, so the form and the server agree. */
export const LIMITS = {
  /** Any one-line box without its own limit: titles, names, places. */
  line: 120,
  bio: 300,
  funFact: 150,
  /** Comma-separated lists: clubs, products and services. */
  list: 300,
  /** A sentence or two: summaries, notes, purposes. */
  short: 300,
  /** Descriptions of quizzes, dues, channels, albums, departments. */
  description: 500,
  /** Longer write-ups: events, projects, election rules. */
  long: 3000,
  announcement: 3000,
  chat: 4000,
  report: 1000,
  answer: 500,
} as const;

/** Form text with one kind of line break, so a new line counts once here as it does in the browser. */
export const formText = (v: FormDataEntryValue | null | undefined) => String(v ?? "").replace(/\r\n?/g, "\n").trim();
