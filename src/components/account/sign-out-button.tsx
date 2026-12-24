import { signOut } from "@/app/(auth)/actions";
import { SubmitButton } from "@/components/forms";

/** For pages outside a set, where there's no account menu. */
export function SignOutButton({ className = "" }: { className?: string }) {
  return (
    <form action={signOut}>
      <SubmitButton className={`btn btn-quiet btn-sm whitespace-nowrap ${className}`} pendingLabel="Signing out…">Sign out</SubmitButton>
    </form>
  );
}
