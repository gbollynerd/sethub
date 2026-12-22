import { createClient } from "@/lib/supabase/server";
import { can, getWorkspace } from "@/lib/workspace";
import { ChannelRail } from "@/components/chat/channel-rail";

export default async function ChatLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ setId: string }>;
}) {
  const { setId } = await params;
  const ws = await getWorkspace(setId);
  const supabase = await createClient();

  const { data: channels } = await supabase
    .from("channels")
    .select(
      "id, name, slug, topic, visibility, is_default, is_announcement, department_id, group_id, message_count, member_count, last_message_at",
    )
    .eq("set_id", setId)
    .is("archived_at", null)
    .order("is_default", { ascending: false })
    .order("name");

  const [{ data: myChannels }, { data: groupNames }, { data: unreadRows }] = await Promise.all([
    supabase
      .from("channel_members")
      .select("channel_id, last_read_at, notify_level")
      .eq("membership_id", ws.membershipId),
    supabase.from("groups").select("channel_id, name").eq("set_id", setId).not("channel_id", "is", null),
    supabase.rpc("my_unread_channels", { p_set: setId }),
  ]);
  const unread = Object.fromEntries(
    ((unreadRows ?? []) as Array<{ channel_id: string; unread: number }>).map((r) => [r.channel_id, r.unread]),
  );
  // Committee channels show the committee's name, not the address-style slug.
  const groupName = new Map((groupNames ?? []).map((g) => [g.channel_id as string, g.name as string]));
  const named = (channels ?? []).map((c) => (c.group_id && groupName.get(c.id) ? { ...c, name: groupName.get(c.id)! } : c));
  // The list is General plus the channels you're in. Admins can also read the names of
  // private channels they aren't in, so those are dropped here rather than in the browser.
  const joined = new Set((myChannels ?? []).map((c) => c.channel_id as string));
  const listed = named.filter((c) => c.is_default || joined.has(c.id) || c.visibility === "public");
  const openCount = named.filter((c) => !c.department_id && !c.is_default && c.visibility === "public" && !joined.has(c.id)).length;

  return (
    <div className="chat-frame -mx-4 -mt-5 flex sm:-mx-7 sm:-mt-8">
      <ChannelRail
        setId={setId}
        channels={listed}
        openCount={openCount}
        departments={ws.departments}
        myDepartmentIds={ws.myDepartments.map((d) => d.id)}
        membership={(myChannels ?? []).map((c) => ({
          channelId: c.channel_id as string,
          lastReadAt: c.last_read_at as string | null,
        }))}
        unread={unread}
        canCreate={can(ws, "channels.create")}
      />
      <div className="flex min-w-0 flex-1 flex-col bg-[var(--color-surface)]">{children}</div>
    </div>
  );
}
