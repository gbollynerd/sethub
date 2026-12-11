import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { can, getWorkspace } from "@/lib/workspace";
import { ChannelView } from "@/components/chat/channel-view";
import { first } from "@/lib/rows";

export const metadata = { title: "Channel" };
export const dynamic = "force-dynamic";

export default async function ChannelPage({
  params,
}: {
  params: Promise<{ setId: string; channelId: string }>;
}) {
  const { setId, channelId } = await params;
  const ws = await getWorkspace(setId);
  const supabase = await createClient();

  const { data: channel } = await supabase
    .from("channels")
    .select(
      "id, name, topic, visibility, is_announcement, is_default, member_count, department_id, group_id, set_departments ( name )",
    )
    .eq("id", channelId)
    .eq("set_id", setId)
    .maybeSingle();

  if (!channel) notFound();

  // Make sure the viewer is a member of the channel so unread tracking works.
  await supabase
    .from("channel_members")
    .upsert(
      { channel_id: channelId, membership_id: ws.membershipId },
      { onConflict: "channel_id,membership_id", ignoreDuplicates: true },
    );

  const [{ data: rawMessages }, { data: channelMembers }, { data: files }] = await Promise.all([
    supabase
      .from("messages")
      .select(
        "id, body, created_at, edited_at, is_pinned, reaction_count, author_id, membership_id, kind, profiles!messages_author_id_fkey ( display_name, avatar_url )",
      )
      .eq("channel_id", channelId)
      .is("deleted_at", null)
      // Newest 200, shown oldest-first below.
      .order("created_at", { ascending: false })
      .limit(200),
    supabase
      .from("channel_members")
      .select("membership_id, set_memberships ( id, profiles!set_memberships_user_id_fkey ( display_name, avatar_url ) )")
      .eq("channel_id", channelId)
      .limit(150),
    supabase
      .from("message_attachments")
      .select("id, message_id, kind, file_name, mime_type, byte_size, storage_path, created_at")
      .eq("channel_id", channelId)
      .order("created_at", { ascending: false })
      .limit(300),
  ]);

  // Attachments live in private storage: sign them for an hour.
  const attachmentRows = (files ?? []) as Array<{
    id: string; message_id: string; kind: string; file_name: string; mime_type: string | null;
    byte_size: number | null; storage_path: string; created_at: string;
  }>;
  const signed = new Map<string, string>();
  if (attachmentRows.length) {
    const { data } = await supabase.storage.from("messages").createSignedUrls(attachmentRows.map((a) => a.storage_path), 3600);
    for (const row of data ?? []) if (row.path && row.signedUrl) signed.set(row.path, row.signedUrl);
  }
  const attachments = attachmentRows.map((a) => ({
    id: a.id, messageId: a.message_id, kind: a.kind, name: a.file_name, mime: a.mime_type,
    size: a.byte_size, path: a.storage_path, createdAt: a.created_at, url: signed.get(a.storage_path) ?? null,
  }));

  const messages = (rawMessages ?? []).slice().reverse().map((m) => {
    const p = first(m.profiles) as { display_name: string | null; avatar_url: string | null } | null;
    return {
      id: m.id as string,
      body: m.body as string | null,
      created_at: m.created_at as string,
      edited_at: m.edited_at as string | null,
      is_pinned: m.is_pinned as boolean,
      reaction_count: m.reaction_count as number,
      author_id: m.author_id as string | null,
      membership_id: m.membership_id as string | null,
      kind: m.kind as string,
      author_name: p?.display_name ?? null,
      author_avatar: p?.avatar_url ?? null,
    };
  });

  const members = (channelMembers ?? [])
    .map((cm) => {
      const sm = first(cm.set_memberships) as
        | { id: string; profiles: unknown }
        | null;
      if (!sm) return null;
      const p = first(sm.profiles as { display_name: string | null; avatar_url: string | null }) as
        | { display_name: string | null; avatar_url: string | null }
        | null;
      return { id: sm.id, name: p?.display_name ?? "Member", avatar: p?.avatar_url ?? null };
    })
    .filter((x): x is { id: string; name: string; avatar: string | null } => Boolean(x));

  const departmentName = (first(channel.set_departments) as { name: string } | null)?.name ?? null;

  const canModerate = can(ws, "messages.moderate", channel.department_id as string | null);
  const canPost = channel.is_announcement
    ? can(ws, "announcements.create", channel.department_id as string | null)
    : true;
  const canManageChannel =
    can(ws, "channels.edit", channel.department_id as string | null) ||
    can(ws, "channels.create", channel.department_id as string | null);

  return (
    <ChannelView
      setId={setId}
      channel={{
        id: channel.id as string,
        name: channel.name as string,
        topic: channel.topic as string | null,
        visibility: channel.visibility as string,
        is_announcement: channel.is_announcement as boolean,
        is_default: channel.is_default as boolean,
        member_count: channel.member_count as number,
        department_name: departmentName,
      }}
      membershipId={ws.membershipId}
      userId={ws.userId}
      canPost={canPost}
      canModerate={canModerate}
      canManageChannel={canManageChannel}
      initialMessages={messages}
      members={members}
      attachments={attachments}
    />
  );
}
