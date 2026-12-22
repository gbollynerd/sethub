import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { can, getWorkspace } from "@/lib/workspace";
import { EmptyState } from "@/components/ui";
import { ChatLanding } from "@/components/chat/chat-landing";

export const metadata = { title: "Chat" };
export const dynamic = "force-dynamic";

// /chat with no channel picked. Phones show the channel list (from the chat
// layout); wider screens open the default channel, or any channel, beside it.
// With no channels at all, admins go to "create a channel".
export default async function ChatIndexPage({
  params,
}: {
  params: Promise<{ setId: string }>;
}) {
  const { setId } = await params;
  const ws = await getWorkspace(setId);
  const supabase = await createClient();

  const { data: defaultChannel } = await supabase
    .from("channels")
    .select("id")
    .eq("set_id", setId)
    .eq("is_default", true)
    .is("archived_at", null)
    .maybeSingle();

  // No General: open one they're in.
  const { data: anyChannel } = await supabase
    .from("channels")
    .select("id, name, is_default, channel_members!inner ( membership_id )")
    .eq("set_id", setId)
    .eq("channel_members.membership_id", ws.membershipId)
    .is("archived_at", null)
    .order("is_default", { ascending: false })
    .order("name")
    .limit(1)
    .maybeSingle();

  const first = defaultChannel ?? anyChannel;
  if (first) {
    return (
      <>
        <h1 className="sr-only">Chat</h1>
        <ChatLanding href={`/s/${setId}/chat/${first.id}`} />
      </>
    );
  }

  if (can(ws, "channels.create")) redirect(`/s/${setId}/chat/new`);

  return (
    <div className="flex h-full items-center justify-center p-8">
      <EmptyState
        icon="chat"
        title="No channels yet"
        description="A set admin needs to create the first channel before chat can start."
      />
    </div>
  );
}
