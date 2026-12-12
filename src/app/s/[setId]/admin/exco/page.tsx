import { redirect } from "next/navigation";

/** EXCO moved to /excos (open to every member); keep old links working. */
export default async function OldExcoPage({ params }: { params: Promise<{ setId: string }> }) {
  const { setId } = await params;
  redirect(`/s/${setId}/excos`);
}
