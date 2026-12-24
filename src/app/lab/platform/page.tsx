import { notFound } from "next/navigation";
import { PlatformView, type PlatformData, type PlatformParams } from "@/components/platform/platform-view";

/** /platform filled with long, made-up queues. Off unless LAYOUT_LAB=1. */
export const dynamic = "force-dynamic";
export const metadata = { title: "Platform lab", robots: { index: false } };

const SCHOOLS = ["King's College, Lagos", "Queen's College, Yaba", "Mayflower School, Ikenne", "Federal Government College, Odogbolu", "Christ the King College, Onitsha", "Loyola College, Ibadan"];
const ago = (days: number) => new Date(Date.now() - days * 86_400_000 - 3_600_000).toISOString();
const id = (p: string, i: number) => `${p}0000000-0000-4000-8000-${String(i).padStart(12, "0")}`.slice(0, 36);

function data(): PlatformData {
  const sets = Array.from({ length: 64 }, (_, i) => ({
    id: id("a", i),
    name: `Class of ${1990 + (i % 35)}${i % 7 === 0 ? " — Old Students' Association Lagos Chapter" : ""}`,
    status: i % 3 === 0 ? "verified" : i % 11 === 0 ? "rejected" : "unverified",
    member_count: (i * 37) % 400,
    created_at: ago(i * 2),
    verified_at: i % 3 === 0 ? ago(i) : null, graduation_year: 1990 + (i % 35), join_policy: "request", discoverable: true,
    institution: { name: SCHOOLS[i % SCHOOLS.length] },
    owner: { display_name: `Owner ${i}`, email: `owner${i}@example.com` },
  }));
  const requests = sets.filter((s, i) => s.status === "unverified" && i % 2 === 1).map((s, i) => ({
    id: id("b", i), set_id: s.id, role_in_set: "Class president", evidence: "Ran the WhatsApp group since 2010; EXCO can confirm.", contact_phone: "+234 800 000 0000", created_at: ago(i % 12),
  }));
  const kinds = ["claim_ownership", "duplicate", "impersonation", "wrong_school", "other"];
  const reports = Array.from({ length: 27 }, (_, i) => ({
    id: id("c", i), set_id: sets[i].id, kind: kinds[i % 5],
    details: "The person who created this set is not part of our class. Our real EXCO runs the group and we'd like to take it over.",
    contact: i % 2 ? "+234 800 111 2222" : null, created_at: ago(i % 15),
    reporter: { display_name: `Reporter ${i}`, email: `r${i}@example.com` },
    sets: { name: sets[i].name, institution: { name: SCHOOLS[i % SCHOOLS.length] } },
  }));
  const suggestions = Array.from({ length: 31 }, (_, i) => ({
    id: id("d", i), name: i % 4 === 0 ? "Kings College" : `Community Grammar School ${i}`, type: "secondary_school",
    city: i % 5 ? "Ikeja" : "", state: "Lagos", country: "Nigeria", website: null, founded_year: 1970 + i, notes: i % 3 ? null : "My alma mater, it's been around since the 70s.",
    status: i < 24 ? "pending" : i % 2 ? "verified" : "rejected", created_at: ago(i % 20), reviewed_at: i < 24 ? null : ago(1), review_note: null,
    submitter: { display_name: `Member ${i}`, email: `m${i}@example.com` }, institution: null,
  }));
  const deletions = Array.from({ length: 23 }, (_, i) => ({
    id: id("e", i), set_id: i < 14 ? sets[i + 1].id : null, set_name: sets[i + 1].name, institution_name: SCHOOLS[(i + 1) % SCHOOLS.length],
    member_count: (i * 13) % 90, reason: "Created by mistake; our class already uses another set.", status: i < 14 ? "pending" : i % 2 ? "approved" : "declined",
    review_note: i < 14 ? null : "Checked with the owner.", created_at: ago(i % 10), reviewed_at: i < 14 ? null : ago(1), requested_by: `u${i}`,
  }));
  return {
    sets, requests, reports, vouchRows: [], suggestions, deletions,
    institutions: [{ id: "x1", name: "King's College, Lagos", city: "Lagos", state: "Lagos", type: "secondary_school" }],
    requesterRows: deletions.map((d, i) => ({ id: d.requested_by, display_name: `Requester ${i}`, email: `q${i}@example.com` })),
  };
}

export default async function PlatformLab({ searchParams }: { searchParams: Promise<PlatformParams> }) {
  if (process.env.LAYOUT_LAB !== "1") notFound();
  return <PlatformView sp={await searchParams} data={data()} access={{ full: true, permissions: [] }} />;
}
