import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Logo } from "@/components/brand";
import { ReportSetForm } from "@/components/verification/report-form";

export const metadata = { title: "Report or claim a set" };
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** For people outside a set — e.g. "someone already created our class and it isn't us". */
export default async function ReportSetPage({ params }: { params: Promise<{ setId: string }> }) {
  const { setId } = await params;
  if (!UUID.test(setId)) notFound();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/sets/${setId}/report`)}`);

  const { data: set } = await supabase
    .from("sets")
    .select("id, name, status, institution:institutions ( name )")
    .eq("id", setId)
    .maybeSingle();
  const inst = (Array.isArray(set?.institution) ? set?.institution[0] : set?.institution) as { name: string } | undefined;

  return (
    <div className="mx-auto min-h-dvh max-w-xl px-5 py-8">
      <Logo href="/app" />
      <h1 className="t-h2 mt-10">Report or claim a set</h1>
      <p className="t-lead mt-2">
        {set ? <><strong>{inst?.name ?? "This school"} · {set.name}</strong>{set.status === "verified" ? " is verified by SetHub." : " isn't verified yet."}</> : "Tell us about the set."}
        {" "}If it was set up by the wrong person, or you&apos;re the class&apos;s rightful organiser, let us know. Reports go privately to the SetHub team.
      </p>
      <div className="mt-8">
        <ReportSetForm setId={setId} />
      </div>
      <Link href="/app" className="btn btn-quiet btn-sm mt-6">← Back</Link>
    </div>
  );
}
