export const RANGES = [
  { key: "7d", label: "7 days", before: "than the 7 days before" },
  { key: "30d", label: "30 days", before: "than the 30 days before" },
  { key: "13w", label: "13 weeks", before: "than the period before" },
  { key: "12m", label: "12 months", before: "than the period before" },
] as const;
export type RangeKey = (typeof RANGES)[number]["key"];

export const VIEWS = [
  { key: "overview", label: "Overview" },
  { key: "users", label: "Users" },
  { key: "sets", label: "Sets" },
  { key: "schools", label: "Schools" },
  { key: "activity", label: "Usage" },
  { key: "money", label: "Money" },
  { key: "app", label: "App & system" },
] as const;
export type ViewKey = (typeof VIEWS)[number]["key"];

type KN = { k: string; n: number };
type Counts = Record<string, number>;
export type Point = {
  at: string; signups: number; accounts: number; joins: number; members: number; sets: number; new_sets: number;
  messages: number; actions: number; people: number; notified: number;
};
export type Currency = {
  currency: string; total: number; payments: number; waiting: number; now: number; before: number; due: number; paid: number; series: number[]; methods: KN[];
};
/** What platform_analytics() returns (migration 0105). */
export type Analytics = {
  generated_at: string; unit: "day" | "week" | "month"; from: string;
  totals: Counts; period: Record<string, { now: number; before: number }>; series: Point[];
  people: { steps: number[]; last_active: Counts; profile: Counts; countries: KN[]; states: KN[]; ages: Counts; work: Counts; sign_in: Counts };
  sets: { status: Counts; joining: Counts; size: Counts; decades: Array<{ k: number; n: number; m: number }>; how_joined: Counts; invites: Counts };
  schools: { types: Array<KN & { w: number }>; states: KN[]; details: Counts; suggestions: Counts };
  usage: { features: Array<KN & { p: number; b: number }>; hours: number[]; weekdays: number[]; content: Counts };
  money: { currencies: Currency[] };
  app: { installs: Counts; push_people: number; devices: Counts; browsers: Counts; notifications: Counts; storage: Array<{ k: string; files: number; bytes: number }>; database_bytes: number };
  waiting: Counts;
};
export type SetRow = {
  id: string; name: string; school: string; status: string; created_at: string; members: number; pending: number; joined_30d: number;
  active_7d: number; actions_30d: number; collected: number; currency: string; total: number;
};
export type SchoolRow = {
  id: string; name: string; type: string; place: string; is_active: boolean; sets: number; members: number; active_7d: number; details: number; total: number;
};
