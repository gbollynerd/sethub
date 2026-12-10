import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { can, getWorkspace } from "@/lib/workspace";
import { PageHeader } from "@/components/ui";
import { AutomationsEditor } from "@/components/admin/automations-editor";
import { readSettings } from "@/lib/set-settings";

export const metadata = { title: "Automations" };
export const dynamic = "force-dynamic";

export default async function AutomationsPage({ params }: { params: Promise<{ setId: string }> }) {
  const { setId } = await params;
  const ws = await getWorkspace(setId);
  if (!can(ws, "settings.manage")) redirect(`/s/${setId}/admin`);

  const supabase = await createClient();
  const { data } = await supabase.from("sets").select("settings").eq("id", setId).maybeSingle();
  const raw = (data?.settings ?? {}) as Record<string, unknown>;

  return (
    <div className="mx-auto max-w-[52rem]">
      <PageHeader
        eyebrow={ws.set.name}
        title="Automations"
        description="Things SetHub does for you: birthday shout-outs, welcoming new members, counting down to set celebrations, and reusable message templates."
      />
      <AutomationsEditor setId={setId} rawSettings={raw} initial={readSettings(raw)} />
    </div>
  );
}
