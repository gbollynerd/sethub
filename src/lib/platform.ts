import { cache } from "react";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { holds, type PlatformAccess, type PlatformPerm } from "@/lib/platform-perms";

/** What the signed-in person may do as a SetHub admin, or null if they aren't one. */
export const getPlatformAccess = cache(async (): Promise<PlatformAccess | null> => {
  const { data } = await (await createClient()).rpc("my_platform_access");
  const row = data as { role?: string; permissions?: PlatformPerm[] } | null;
  return row?.role ? { full: row.role === "superadmin", permissions: row.permissions ?? [] } : null;
});

/** For SetHub admin pages: anyone without the permission gets the 404 page. The database checks again. */
export async function requirePlatform(perm?: PlatformPerm): Promise<PlatformAccess> {
  const access = await getPlatformAccess();
  if (!access || (perm && !holds(access, perm))) notFound();
  return access;
}
