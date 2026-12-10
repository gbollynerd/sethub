import { redirect } from "next/navigation";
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
    .select("id, title, url, description, category, is_pinned")
    .eq("set_id", setId)
    .order("is_pinned", { ascending: false })
    .order("sort_order");

  async function addLink(formData: FormData) {
    "use server";
    const supabase = await createClient();
    const workspace = await getWorkspace(setId);
    if (!can(workspace, "links.manage")) redirect(`/s/${setId}/resources/links`);

    const back = (msg: string) => redirect(`/s/${setId}/resources/links?error=${encodeURIComponent(msg)}#add`);
    const title = String(formData.get("title") ?? "").trim();
    const url = safeHttpUrl(String(formData.get("url") ?? ""));
    const description = String(formData.get("description") ?? "").trim();
    const category = String(formData.get("category") ?? "other");
    if (!title || title.length > 80) back("Give the link a title (up to 80 characters).");
    if (!url || url.length > 2000) back("Enter a full web address that starts with https://");
    if (description.length > 200) back("Keep the description under 200 characters.");

    const { count } = await supabase.from("useful_links").select("id", { count: "exact", head: true }).eq("set_id", setId);
    const { error } = await supabase.from("useful_links").insert({
      set_id: setId,
      title,
      url,
      description: description || null,
      category: CATEGORY_VALUES.has(category) ? category : "other",
      is_pinned: Boolean(formData.get("is_pinned")),
      sort_order: (count ?? 0) + 1,
      created_by: workspace.userId,
    });
    if (error) back("Couldn't save that link. Please try again.");

    redirect(`/s/${setId}/resources/links?added=1`);
  }

  return (
    <div className="mx-auto max-w-[62rem]">
      <PageHeader
        eyebrow={ws.set.name}
        title="Useful links"
        description="The handful of URLs everybody keeps asking for — school website, payment portal, the WhatsApp group, the shared drive."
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
                  </span>
                  {l.description ? (
                    <span className="mt-0.5 block truncate text-sm text-[var(--color-muted)]">{l.description}</span>
                  ) : null}
                  <span className="mt-1 block truncate text-xs text-[var(--color-subtle)]">{l.url}</span>
                </span>
                <Badge>{titleCase(l.category)}</Badge>
              </a>
            </li>
          ))}
        </ul>
      )}

      {canManage && (links?.length ?? 0) > 0 ? (
        <LinkManager
          links={(links ?? []).map((l) => ({ id: l.id as string, title: l.title as string, is_pinned: Boolean(l.is_pinned) }))}
        />
      ) : null}

      {canManage ? (
        <Card>
          <div id="add" />
          <SectionHeader title="Add a link" />
          {formError ? <div className="mb-4"><Alert tone="error">{formError}</Alert></div> : null}
          {added ? <div className="mb-4"><Alert tone="success">Link added.</Alert></div> : null}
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
            <label className="flex cursor-pointer items-center gap-2.5 text-sm sm:col-span-2">
              <input type="checkbox" name="is_pinned" className="h-4 w-4 accent-[var(--color-brand)]" />
              Pin to the top
            </label>
            <button className="btn btn-primary sm:col-span-2">
              <IconPlus size={16} /> Add link
            </button>
          </form>
        </Card>
      ) : null}
    </div>
  );
}
