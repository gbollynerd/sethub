import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getWorkspace } from "@/lib/workspace";
import { EmptyState } from "@/components/ui";
import { IconHash, IconMegaphone } from "@/components/icons";
import { JoinChannelButton } from "@/components/chat/join-channel-button";
import { plural } from "@/lib/format";

export const metadata = { title: "Browse channels" };
export const dynamic = "force-dynamic";

/** Open channels you haven't joined. The chat list itself only shows the ones you're in. */
export default async function BrowseChannelsPage({ params }: { params: Promise<{ setId: string }> }) {
  const { setId } = await params;
  const ws = await getWorkspace(setId);
  const supabase = await createClient();

  const [{ data: channels }, { data: mine }, { data: groups }] = await Promise.all([
    supabase
      .from("channels")
      .select("id, name, topic, is_announcement, group_id, member_count")
      .eq("set_id", setId)
      .eq("visibility", "public")
      .eq("is_default", false)
      .is("department_id", null)
      .is("archived_at", null)
      .order("name"),
    supabase.from("channel_members").select("channel_id").eq("membership_id", ws.membershipId),
    supabase.from("groups").select("id, name, description, channel_id").eq("set_id", setId).not("channel_id", "is", null),
  ]);
  const joined = new Set((mine ?? []).map((c) => c.channel_id as string));
  const groupOf = new Map((groups ?? []).map((g) => [g.channel_id as string, g]));
  const open = (channels ?? []).filter((c) => !joined.has(c.id as string));

  return (
    <div data-nav-scroll className="scroll-slim min-h-0 flex-1 overflow-y-auto">
    <div className="mx-auto w-full max-w-xl px-5 pt-8 pb-8">
      <Link href={`/s/${setId}/chat`} className="btn btn-quiet btn-sm mb-4">← Back to chat</Link>
      <h1 className="t-h2">Open channels</h1>
      <p className="t-lead mb-6 mt-2">Anyone in the set can join these. Once you join, the channel appears in your list.</p>
      {open.length ? (
        <ul className="space-y-2">
          {open.map((c) => {
            const group = c.group_id ? groupOf.get(c.id as string) : undefined;
            const name = (group?.name as string | undefined) ?? (c.name as string);
            const about = (c.topic as string | null) ?? (group?.description as string | null | undefined);
            return (
              <li key={c.id as string} className="card flex items-center gap-3.5 p-4">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[var(--color-brand-soft)] text-[var(--color-brand-dark)]">
                  {c.is_announcement ? <IconMegaphone size={18} /> : <IconHash size={18} />}
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="truncate text-sm font-semibold">{name}</h2>
                  <p className="line-clamp-2 text-xs text-[var(--color-muted)]">
                    {plural(c.member_count as number, "member")}{about ? ` · ${about}` : ""}
                  </p>
                </div>
                {/* A group's channel comes with joining the group. */}
                {c.group_id ? (
                  <Link href={`/s/${setId}/community/groups/${c.group_id}`} className="btn btn-ghost btn-sm shrink-0" aria-label={`View ${name}`}>View group</Link>
                ) : ws.visiting ? (
                  <Link href={`/s/${setId}/chat/${c.id}`} className="btn btn-ghost btn-sm shrink-0" aria-label={`Read ${name}`}>Read</Link>
                ) : (
                  <JoinChannelButton setId={setId} channelId={c.id as string} membershipId={ws.membershipId} name={name} />
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <EmptyState icon="chat" title="You're in every open channel" description="New open channels will show up here." />
      )}
    </div>
    </div>
  );
}
