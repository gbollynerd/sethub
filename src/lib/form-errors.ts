import { redirect } from "next/navigation";

type DbError = { message: string; code?: string } | null;
type WriteResult = { error: DbError; data?: unknown };

/** Turn a database error into something a member can act on. */
export function friendlyDbError(error: NonNullable<DbError>): string {
  const msg = error.message ?? "";
  if (error.code === "42501" || /row-level security|permission denied/i.test(msg)) {
    return "You don't have permission to do that.";
  }
  if (error.code === "23505") return "Something with that name already exists. Try a different one.";
  if (error.code === "23514" || error.code === "22P02" || error.code === "23502") {
    return "Some of the details aren't valid. Check the form and try again.";
  }
  // Messages raised by our own database functions are already written for members.
  if (error.code === "P0001") return msg;
  return "That didn't save. Please try again.";
}

/** Send the member back to the form with a message shown under the page title. */
export function failBack(back: string, message: string): never {
  redirect(`${back}${back.includes("?") ? "&" : "?"}formError=${encodeURIComponent(message)}`);
}

/**
 * Stop a server action when a write failed, instead of redirecting as if it
 * worked. With expectRows, an update or delete that matched nothing (usually
 * because permissions hid the row) counts as a failure too; the query needs
 * `.select("id")` for that.
 */
export function ensureSaved(result: WriteResult, back: string, opts: { expectRows?: boolean } = {}) {
  if (result.error) failBack(back, friendlyDbError(result.error));
  if (opts.expectRows && Array.isArray(result.data) && result.data.length === 0) {
    failBack(back, "That didn't save — you may not have permission to change it, or it no longer exists.");
  }
}
