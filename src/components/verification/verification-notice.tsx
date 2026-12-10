import Link from "next/link";
import { IconShield } from "@/components/icons";

/** Slim strip shown while a set is unverified. */
export function VerificationNotice({ setId, manager, status }: { setId: string; manager: boolean; status: string }) {
  if (status === "verified") return null;
  const href = `/s/${setId}/settings/verification`;
  const rejected = status === "rejected";
  return (
    <div className={`mb-5 flex flex-wrap items-center gap-3 rounded-[var(--radius-md)] border px-4 py-3 text-sm ${
      rejected ? "border-[var(--color-critical)]/30 bg-[var(--color-critical-soft)]" : "border-[var(--color-caution)]/30 bg-[var(--color-caution-soft)]"
    }`}>
      <IconShield size={18} className={`shrink-0 ${rejected ? "text-[var(--color-critical-ink)]" : "text-[var(--color-caution-ink)]"}`} />
      <p className="min-w-0 flex-1">
        {manager
          ? rejected
            ? <>SetHub needs more information before verifying this set. Dues and fundraising stay locked until then.</>
            : <><strong>This set isn&apos;t verified yet.</strong> Dues and fundraising unlock once SetHub confirms you represent the class.</>
          : <><strong>Unverified set.</strong> SetHub hasn&apos;t confirmed who runs it yet. Recognise the organiser? Vouch for them — or report a problem.</>}
      </p>
      <Link href={href} className="btn btn-ghost btn-sm shrink-0 !bg-[var(--color-surface)]">
        {manager ? (rejected ? "See what's needed" : "Get verified") : "Vouch or report"}
      </Link>
    </div>
  );
}
