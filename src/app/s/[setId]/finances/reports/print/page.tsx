import { redirect } from "next/navigation";

/** Moved to /print/finance/:setId (outside the app shell so it prints cleanly). */
export default async function OldPrintRoute({
  params,
  searchParams,
}: {
  params: Promise<{ setId: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { setId } = await params;
  const sp = await searchParams;
  const q = new URLSearchParams(Object.entries(sp).filter(([, v]) => v) as [string, string][]);
  if (!q.get("scope")) q.set("scope", "full_report");
  redirect(`/print/finance/${setId}?${q.toString()}`);
}
