import Link from "next/link";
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

  if (!channel) return <NoAccess setId={setId} />;

  // Linked committee, if any (for the members panel).
  const { data: linkedGroup } = channel.group_id
    ? await supabase.from("groups").select("id, name").eq("id", channel.group_id as string).maybeSingle()
    : { data: null };

  // Make sure the viewer is a member of the channel so unread tracking works.
  // Not on committee channels: membership there comes from the committee.
  if (!channel.group_id && !ws.visiting) {
    await supabase
      .from("channel_members")
      .upsert(
        { channel_id: channelId, membership_id: ws.membershipId },
        { onConflict: "channel_id,membership_id", ignoreDuplicates: true },
      );
  }

  // Admins can read a private channel's settings, but only its members can open it.
  if (channel.visibility === "private") {
    const { count } = await supabase
      .from("channel_members")
      .select("id", { count: "exact", head: true })
      .eq("channel_id", channelId)
      .eq("membership_id", ws.membershipId);
    if (!count) return <NoAccess setId={setId} />;
  }

  const [{ data: rawMessages }, { data: channelMembers }, { data: files }] = await Promise.all([
    supabase
      .from("messages")
      .select(
        "id, body, created_at, edited_at, is_pinned, reaction_count, author_id, membership_id, kind, profiles!messages_author_id_fkey ( display_name, avatar_url )",
      )
      .eq("channel_id", channelId)
      .is("deleted_at", null)
      // Newest 50, shown oldest-first below; older ones load on request.
      .order("created_at", { ascending: false })
      .limit(50),
    supabase
      .from("channel_members")
      .select("membership_id, role, set_memberships ( id, profiles!set_memberships_user_id_fkey ( display_name, avatar_url ) )")
      .eq("channel_id", channelId)
      .limit(1000),
    supabase
      .from("message_attachments")
      .select("id, message_id, kind, file_name, mime_type, byte_size, storage_path, created_at")
      .eq("channel_id", channelId)
      .order("created_at", { ascending: false })
      .limit(100),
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
      return { id: sm.id, name: p?.display_name ?? "Member", avatar: p?.avatar_url ?? null, role: cm.role as string };
    })
    .filter((x): x is { id: string; name: string; avatar: string | null; role: string } => Boolean(x))
    .sort((a, b) => Number(b.role !== "member") - Number(a.role !== "member") || a.name.localeCompare(b.name));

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
        name: (linkedGroup?.name as string | undefined) ?? (channel.name as string),
        topic: channel.topic as string | null,
        visibility: channel.visibility as string,
        is_announcement: channel.is_announcement as boolean,
        is_default: channel.is_default as boolean,
        member_count: channel.member_count as number,
        department_name: departmentName,
        department_id: (channel.department_id as string | null) ?? null,
        linked_group: linkedGroup ? { id: linkedGroup.id as string, name: linkedGroup.name as string } : null,
      }}
      membershipId={ws.membershipId}
      userId={ws.userId}
      canPost={canPost && !ws.visiting}
      canModerate={canModerate}
      canManageChannel={canManageChannel}
      initialMessages={messages}
      hasEarlier={(rawMessages ?? []).length === 50}
      members={members}
      attachments={attachments}
    />
  );
}

function NoAccess({ setId }: { setId: string }) {
  return (
    <div className="mx-auto max-w-md px-4 py-16 text-center">
      <p className="font-display text-lg font-semibold">You don&rsquo;t have access to this channel</p>
      <p className="mt-2 text-sm leading-relaxed text-[var(--color-muted)]">
        It may be private, or it may have been removed. If it belongs to a committee, ask its chair or an
        admin to add you to the committee, and the channel will appear in your Chat.
      </p>
      <Link href={`/s/${setId}/chat`} className="btn btn-primary btn-sm mt-5">Back to Chat</Link>
    </div>
  );
}
