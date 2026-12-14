import { CopyButton } from "@/components/share-link";
import Link from "next/link";
import { redirect } from "next/navigation";
import { RemoveOwnItem } from "@/components/resources/review-actions";
import { RESOURCE_STATUS, visibleTo, type ResourceStatus } from "@/lib/resource-status";
import { createClient } from "@/lib/supabase/server";
import { can, getWorkspace } from "@/lib/workspace";
import { Badge, Card, EmptyState, PageHeader, SectionHeader } from "@/components/ui";
import { IconLink, IconPlus, IconWhatsapp, IconGlobe } from "@/components/icons";
import { titleCase } from "@/lib/format";
import { safeHref, safeHttpUrl } from "@/lib/validate";
import { Alert } from "@/components/forms";
import { LinkManager } from "@/components/resources/link-manager";

export const metadata = { title: "Useful links" };
export const dynamic = "force-dynamic";

const CATEGORIES = [
  { value: "school", label: "School" },
  { value: "alumni", label: "Alumni association" },
  { value: "payment", label: "Payment" },
  { value: "social", label: "Social / WhatsApp" },
  { value: "drive", label: "Shared drive" },
  { value: "project", label: "Project" },
  { value: "form", label: "Form" },
  { value: "other", label: "Other" },
];

const CATEGORY_VALUES = new Set(CATEGORIES.map((c) => c.value));

export default async function LinksPage({
  params,
  searchParams,
}: {
  params: Promise<{ setId: string }>;
  searchParams: Promise<{ error?: string; added?: string }>;
}) {
  const { setId } = await params;
  const { error: formError, added } = await searchParams;
  const ws = await getWorkspace(setId);
  const supabase = await createClient();
  const canManage = can(ws, "links.manage");

  const { data: links } = await supabase
    .from("useful_links")
    .select("id, title, url, description, category, is_pinned, status, review_note, created_by")
    .eq("set_id", setId)
    .or(visibleTo(ws.userId, "created_by"))
    .order("is_pinned", { ascending: false })
    .order("sort_order");

  const { count: waitingCount } = canManage
    ? await supabase.from("useful_links").select("id", { count: "exact", head: true }).eq("set_id", setId).eq("status", "pending")
    : { count: 0 };

  async function addLink(formData: FormData) {
    "use server";
    const supabase = await createClient();
    const workspace = await getWorkspace(setId);
    const manager = can(workspace, "links.manage");

    const back = (msg: string) => redirect(`/s/${setId}/resources/links?error=${encodeURIComponent(msg)}#add`);
    const title = String(formData.get("title") ?? "").trim();
    const url = safeHttpUrl(String(formData.get("url") ?? ""));
    const description = String(formData.get("description") ?? "").trim();
    const category = String(formData.get("category") ?? "other");
    if (!title || title.length > 80) back("Give the link a title (up to 80 characters).");
    if (!url || url.length > 2000) back("Enter a full web address that starts with https://");
    if (description.length > 200) back("Keep the description under 200 characters.");

    const { count } = await supabase.from("useful_links").select("id", { count: "exact", head: true }).eq("set_id", setId);
    const { data: saved, error } = await supabase.from("useful_links").insert({
      set_id: setId,
      title,
      url,
      description: description || null,
      category: CATEGORY_VALUES.has(category) ? category : "other",
      is_pinned: manager && Boolean(formData.get("is_pinned")),
      sort_order: (count ?? 0) + 1,
      created_by: workspace.userId,
    }).select("status").single();
    if (error) back("Couldn't save that link. Please try again.");

    redirect(`/s/${setId}/resources/links?added=${saved?.status === "pending" ? "pending" : "1"}#add`);
  }

  return (
    <div className="mx-auto max-w-[76rem]">
      <PageHeader
        eyebrow={ws.set.name}
        title="Useful links"
        description="Important links for your set, such as the school website and the WhatsApp group."
      />

      {!links?.length ? (
        <EmptyState icon="link" title="No links saved" description="Add the school website and the WhatsApp group to start." />
      ) : (
        <ul className="stagger mb-8 grid gap-3 sm:grid-cols-2">
          {links.map((l) => (
            <li key={l.id}>
              <a
                href={safeHref(l.url)} target="_blank" rel="noopener noreferrer"
                className="card card-hover flex items-start gap-3.5 p-4"
              >
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[var(--radius-md)] bg-[var(--color-brand-soft)] text-[var(--color-brand-dark)]">
                  {l.category === "social" ? <IconWhatsapp size={18} /> : l.category === "school" ? <IconGlobe size={18} /> : <IconLink size={18} />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="truncate font-display text-[0.95rem] font-semibold">{l.title}</span>
                    {l.is_pinned ? <Badge icon="pin">Pinned</Badge> : null}
                    {l.status !== "approved" ? (
                      <Badge tone={RESOURCE_STATUS[l.status as ResourceStatus].tone}>{RESOURCE_STATUS[l.status as ResourceStatus].label}</Badge>
                    ) : null}
                  </span>
                  {l.description ? (
                    <span className="mt-0.5 block truncate text-sm text-[var(--color-muted)]">{l.description}</span>
                  ) : null}
                  <span className="mt-1 block truncate text-xs text-[var(--color-subtle)]">{l.url}</span>
                  {l.status === "rejected" && l.review_note ? (
                    <span className="mt-1 block text-xs text-[var(--color-critical-ink)]">{l.review_note as string}</span>
                  ) : null}
                </span>
                <Badge>{titleCase(l.category)}</Badge>
              </a>
              <div className="mt-1 flex items-center justify-end gap-1">
                <CopyButton value={l.url as string} />
                {!canManage && l.created_by === ws.userId ? (
                  <RemoveOwnItem table="useful_links" id={l.id as string} label={`"${l.title}"`} />
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}

      {canManage && (links ?? []).some((l) => l.status === "approved") ? (
        <LinkManager
          links={(links ?? []).filter((l) => l.status === "approved").map((l) => ({ id: l.id as string, title: l.title as string, is_pinned: Boolean(l.is_pinned) }))}
        />
      ) : null}

      {canManage && waitingCount ? (
        <Link href={`/s/${setId}/resources/review`} className="mb-4 flex items-center justify-between gap-3 rounded-[var(--radius-md)] bg-[var(--color-caution-soft)] px-4 py-3 text-sm font-semibold text-[var(--color-caution-ink)]">
          {waitingCount} suggested link{waitingCount === 1 ? "" : "s"} waiting for your approval
          <span>Review →</span>
        </Link>
      ) : null}

      {(
        <Card>
          <div id="add" />
          <SectionHeader title={canManage ? "Add a link" : "Suggest a link"} hint={canManage ? undefined : "An admin approves it before it's shared"} />
          {formError ? <div className="mb-4"><Alert tone="error">{formError}</Alert></div> : null}
          {added ? (
            <div className="mb-4">
              <Alert tone="success">{added === "pending" ? "Thanks. An admin will check the link before it's shared with the set." : "Link added."}</Alert>
            </div>
          ) : null}
          <form action={addLink} className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="field-label" htmlFor="title">Title</label>
              <input id="title" name="title" required maxLength={80} className="field" placeholder="Class of 2012 WhatsApp group" />
            </div>
            <div>
              <label className="field-label" htmlFor="url">URL</label>
              <input id="url" name="url" type="url" required maxLength={2000} pattern="https?://.+" className="field" placeholder="https://chat.whatsapp.com/…" />
            </div>
            <div>
              <label className="field-label" htmlFor="category">Category</label>
              <select id="category" name="category" className="field">
                {CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
              </select>
            </div>
            <div>
              <label className="field-label" htmlFor="description">Description</label>
              <input id="description" name="description" maxLength={200} className="field" placeholder="Main group — everyone" />
            </div>
            {canManage ? (
              <label className="flex cursor-pointer items-center gap-2.5 text-sm sm:col-span-2">
                <input type="checkbox" name="is_pinned" className="h-4 w-4 accent-[var(--color-brand)]" />
                Pin to the top
              </label>
            ) : null}
            <button className="btn btn-primary sm:col-span-2">
              <IconPlus size={16} /> {canManage ? "Add link" : "Suggest link"}
            </button>
          </form>
        </Card>
      )}
    </div>
  );
}
