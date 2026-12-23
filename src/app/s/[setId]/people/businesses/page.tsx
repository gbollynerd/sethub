import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getWorkspace } from "@/lib/workspace";
import { EmptyState, PageHeader } from "@/components/ui";
import { LiveSearch, LiveSelect } from "@/components/filters";
import { BusinessCard, type BusinessCardData } from "@/components/business/business-card";
import { groupCategories, inLocation, locationOptions } from "@/lib/business";
import { first } from "@/lib/rows";

export const metadata = { title: "Alumni businesses" };

export default async function BusinessesPage({
  params,
  searchParams,
}: {
  params: Promise<{ setId: string }>;
  searchParams: Promise<{ q?: string; category?: string; location?: string }>;
}) {
  const { setId } = await params;
  const sp = await searchParams;
  const ws = await getWorkspace(setId);
  const supabase = await createClient();

  // Businesses are global to a person; discovery is scoped to this set's members.
  const { data: members } = await supabase
    .from("set_memberships")
    .select("user_id, id, profiles!set_memberships_user_id_fkey ( display_name, avatar_url )")
    .eq("set_id", setId)
    .eq("status", "active");

  const userIds = (members ?? []).map((m) => m.user_id);
  const ownerLookup = new Map(
    (members ?? []).map((m) => {
      const p = first(m.profiles) as { display_name: string | null; avatar_url: string | null } | null;
      return [m.user_id, { href: `/s/${setId}/people/${m.id}`, name: p?.display_name ?? "Member", avatar: p?.avatar_url ?? null }];
    }),
  );

  const { data } = await supabase
    .from("businesses")
    .select("id, owner_id, name, category, description, logo_url, website, whatsapp, instagram, linkedin, email, city, state, country, offerings")
    .in("owner_id", userIds.length ? userIds : ["00000000-0000-0000-0000-000000000000"])
    .eq("is_published", true)
    .order("name");
  const all = (data ?? []) as Array<BusinessCardData & { owner_id: string }>;

  // Filtered here rather than in the query, so the dropdowns always offer every choice.
  const q = (sp.q ?? "").trim().toLowerCase();
  const shown = all.filter(
    (b) =>
      (!sp.category || b.category === sp.category) &&
      (!sp.location || inLocation(b, sp.location)) &&
      (!q || [b.name, b.category, b.description, ...(b.offerings ?? [])].some((t) => t?.toLowerCase().includes(q))),
  );
  const categories = groupCategories(all.map((b) => b.category).filter(Boolean) as string[]);
  const locations = locationOptions(all);
  const filtered = Boolean(q || sp.category || sp.location);

  const mine = (
    <Link href={`/account/business?set=${setId}`} className="btn btn-primary btn-sm">
      {all.some((b) => b.owner_id === ws.userId) ? "Edit my business" : "List my business"}
    </Link>
  );

  return (
    <div className="mx-auto max-w-[76rem]">
      <PageHeader
        eyebrow={ws.set.name}
        title="Alumni businesses"
        description="Businesses run by members of your set."
        action={mine}
      />

      {all.length || filtered ? (
        <div className="card mb-5 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_15rem_15rem]">
          <LiveSearch placeholder="Name, product or service" label="Search businesses by name, product or service" className="sm:col-span-2 lg:col-span-1" />
          <LiveSelect name="category" label="Category" allLabel="All categories" groups={categories} />
          <LiveSelect name="location" label="Location" allLabel="All locations" groups={locations} />
        </div>
      ) : null}

      {shown.length ? (
        <div className="stagger grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((b) => <BusinessCard key={b.id} business={b} owner={ownerLookup.get(b.owner_id) ?? null} />)}
        </div>
      ) : filtered ? (
        <EmptyState
          icon="briefcase"
          title="No businesses match"
          description="Try another category or location, or clear the filters."
          action={<a href={`/s/${setId}/people/businesses`} className="btn btn-ghost btn-sm">Clear filters</a>}
        />
      ) : (
        <EmptyState
          icon="briefcase"
          title="No businesses listed yet"
          description="Add your business so members of your set can find it."
          action={mine}
        />
      )}
    </div>
  );
}

export const dynamic = "force-dynamic";
