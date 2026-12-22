import Link from "next/link";
import { IconChevron } from "@/components/icons";

export interface ProfileStep {
  key: string;
  label: string;
  done: boolean;
  href: string;
  /** Something the set's organisers rely on: who this is, their class, house, hostel, department. */
  needed?: boolean;
}

/**
 * "Finish your profile" card with a progress ring. Hidden once everything is
 * done. Shows what the set needs first, then a few more, so it never feels like a form.
 */
export function ProfileProgress({ steps }: { steps: ProfileStep[] }) {
  const done = steps.filter((s) => s.done).length;
  if (done === steps.length) return null;
  const pct = Math.round((done / steps.length) * 100);
  const r = 26;
  const c = 2 * Math.PI * r;
  const missing = steps.filter((s) => !s.done);
  const needed = missing.filter((s) => s.needed);
  const todo = needed.length ? needed : missing.slice(0, 3);

  return (
    <div className="card mb-6 flex items-center gap-4 p-4 sm:p-5">
      <div className="relative h-[68px] w-[68px] shrink-0">
        <svg viewBox="0 0 64 64" className="h-full w-full -rotate-90" aria-hidden="true">
          <circle cx="32" cy="32" r={r} fill="none" stroke="var(--color-surface-2)" strokeWidth="7" />
          <circle
            cx="32" cy="32" r={r} fill="none" stroke="var(--color-brand)" strokeWidth="7" strokeLinecap="round"
            strokeDasharray={c} strokeDashoffset={c - (c * pct) / 100}
          />
        </svg>
        <span className="tabular absolute inset-0 grid place-items-center font-display text-[0.95rem] font-semibold">{pct}%</span>
      </div>
      <div className="min-w-0 flex-1">
        <p className="font-display text-[0.98rem] font-semibold">Finish your profile</p>
        <p className="text-xs text-[var(--color-muted)]">{needed.length ? "Your set's organisers need these to know who you are." : "Complete your profile so classmates can find you."} {steps.length - done} step{steps.length - done === 1 ? "" : "s"} left.</p>
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {todo.map((s) => (
            <li key={s.key}>
              <Link href={s.href} className="chip transition hover:border-[var(--color-brand)] hover:text-[var(--color-brand-dark)]">
                + {s.label}
              </Link>
            </li>
          ))}
        </ul>
      </div>
      <Link href={todo[0]?.href ?? "#"} className="btn btn-quiet btn-icon hidden sm:inline-flex" aria-label="Continue">
        <IconChevron size={18} />
      </Link>
    </div>
  );
}
