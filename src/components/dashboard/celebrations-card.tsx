import Link from "next/link";
import { Avatar, Card, SectionHeader } from "@/components/ui";
import { countdownLabel } from "@/lib/set-settings";

export interface BirthdayRow {
  membership_id: string;
  name: string;
  avatar_url: string | null;
  birth_month: number;
  birth_day: number;
  days_until: number;
  is_today: boolean;
  cards_this_year: number;
}

export interface SetDateRow {
  id: string;
  title: string;
  month: number;
  day: number;
  note?: string;
  days: number;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Birthdays (next 7 days) and the set's own celebration dates (next 30). */
export function CelebrationsCard({
  setId,
  birthdays,
  dates,
  myMembershipId,
}: {
  setId: string;
  birthdays: BirthdayRow[];
  dates: SetDateRow[];
  myMembershipId: string;
}) {
  if (!birthdays.length && !dates.length) return null;
  const today = birthdays.filter((b) => b.is_today);
  const soon = birthdays.filter((b) => !b.is_today);

  return (
    <Card>
      <SectionHeader title="Celebrations" hint="Birthdays this week and set dates coming up" href={`/s/${setId}/birthdays`} linkLabel="All birthdays" />

      {today.length ? (
        <ul className="mb-4 space-y-2">
          {today.map((b) => {
            const me = b.membership_id === myMembershipId;
            return (
              <li key={b.membership_id} className="celebrate-banner flex items-center gap-3 rounded-[var(--radius-md)] p-3.5">
                <Avatar name={b.name} src={b.avatar_url} size={44} ring href={`/s/${setId}/people/${b.membership_id}`} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-display font-semibold">{me ? "Happy birthday to you! 🎉" : `${b.name.split(" ")[0]}'s birthday is today 🎂`}</p>
                  <p className="text-xs opacity-80">
                    {b.cards_this_year ? `${b.cards_this_year} card${b.cards_this_year === 1 ? "" : "s"} so far` : me ? "Your classmates are celebrating you" : "Be the first to send a card"}
                  </p>
                </div>
                <Link href={`/s/${setId}/people/${b.membership_id}#cards`} className="btn btn-sm shrink-0 bg-white text-[var(--color-brand-deep)] hover:bg-white/90">
                  {me ? "See cards" : "Send a card"}
                </Link>
              </li>
            );
          })}
        </ul>
      ) : null}

      {soon.length || dates.length ? (
        <ul className="space-y-2.5">
          {soon.map((b) => (
            <li key={b.membership_id}>
              <Link href={`/s/${setId}/people/${b.membership_id}`} className="flex items-center gap-3">
                <Avatar name={b.name} src={b.avatar_url} size={34} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{b.name}</span>
                  <span className="block text-xs text-[var(--color-subtle)]">🎂 {MONTHS[b.birth_month - 1]} {b.birth_day}</span>
                </span>
                <span className="chip shrink-0">{countdownLabel(b.days_until)}</span>
              </Link>
            </li>
          ))}
          {dates.map((d) => (
            <li key={d.id} className="flex items-center gap-3">
              <span className="grid h-[34px] w-[34px] shrink-0 place-items-center rounded-[var(--radius-sm)] bg-[var(--color-gold-soft,#fbf0d6)] text-center text-[0.58rem] font-semibold uppercase leading-tight text-[var(--color-ink-2)]">
                {MONTHS[d.month - 1]}<br />{d.day}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{d.title}</span>
                {d.note ? <span className="block truncate text-xs text-[var(--color-subtle)]">{d.note}</span> : null}
              </span>
              <span className={`chip shrink-0 ${d.days === 0 ? "chip-brand" : ""}`}>{countdownLabel(d.days)}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </Card>
  );
}
