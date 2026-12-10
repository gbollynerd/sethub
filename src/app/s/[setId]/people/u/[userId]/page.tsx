import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getWorkspace } from "@/lib/workspace";

/** /s/<set>/people/u/<userId> → that person's profile in this set. */
export default async function ProfileByUser({ params }: { params: Promise<{ setId: string; userId: string }> }) {
  const { setId, userId } = await params;
  await getWorkspace(setId);
  const supabase = await createClient();
  const { data } = await supabase
    .from("set_memberships")
    .select("id")
    .eq("set_id", setId)
    .eq("user_id", userId)
    .maybeSingle();
  if (!data) notFound();
  redirect(`/s/${setId}/people/${data.id}`);
}
