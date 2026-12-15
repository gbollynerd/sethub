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
  const [{ data }, { data: priv }] = await Promise.all([
    supabase.from("sets").select("settings").eq("id", setId).maybeSingle(),
    supabase.from("set_private_settings").select("whatsapp_group_url").eq("set_id", setId).maybeSingle(),
  ]);
  // The WhatsApp link is kept in set_private_settings (members only). Saving still sends it with the
  // settings; a database trigger moves it across, so it never sits in the widely readable settings.
  const raw = { ...((data?.settings ?? {}) as Record<string, unknown>), whatsappGroupUrl: priv?.whatsapp_group_url ?? "" };

  return (
    <div className="mx-auto max-w-[76rem]">
      <PageHeader
        eyebrow={ws.set.name}
        title="Automations & links"
        description="Your WhatsApp group link, birthday shout-outs, welcoming new members, set celebration dates, and reusable message templates."
      />
      <AutomationsEditor setId={setId} rawSettings={raw} initial={readSettings(raw)} />
    </div>
  );
}
