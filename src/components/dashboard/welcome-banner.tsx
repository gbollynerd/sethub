import Link from "next/link";
import { IconSparkle } from "@/components/icons";

/** Shown once on the dashboard right after someone joins. */
export function WelcomeBanner({ setId, place }: { setId: string; place: string }) {
  return (
    <div className="card-brand animate-pop mb-6 flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
      <IconSparkle size={26} className="shrink-0 text-white" />
      <div className="min-w-0 sm:flex-1">
        <p className="font-display text-base font-semibold text-white">
          Welcome to {place}
        </p>
        <p className="mt-0.5 text-sm text-white/80">
          Say hello in #general, then complete your set profile so classmates can find you.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Link href={`/s/${setId}/chat`} className="btn btn-sm bg-white text-[var(--color-brand-fixed)] hover:bg-white/90">
          Open chat
        </Link>
        <Link href={`/s/${setId}/settings/profile`} className="btn btn-sm border-white/40 text-white hover:bg-white/10">
          My set profile
        </Link>
      </div>
    </div>
  );
}
