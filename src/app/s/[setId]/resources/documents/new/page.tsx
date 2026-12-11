import Link from "next/link";
import { redirect } from "next/navigation";
import { can, getWorkspace } from "@/lib/workspace";
import { Card, PageHeader } from "@/components/ui";
import { FileUploadForm } from "@/components/resources/file-upload-form";

export const metadata = { title: "Upload a document" };
export const dynamic = "force-dynamic";

const CATEGORIES = [
  { value: "general", label: "General" },
  { value: "constitution", label: "Constitution" },
  { value: "minutes", label: "Minutes" },
  { value: "financial", label: "Financial" },
  { value: "project", label: "Project" },
  { value: "election", label: "Election" },
  { value: "correspondence", label: "Correspondence" },
  { value: "form", label: "Form" },
  { value: "historical", label: "Historical" },
  { value: "policy", label: "Policy" },
];

export default async function NewDocumentPage({ params }: { params: Promise<{ setId: string }> }) {
  const { setId } = await params;
  const ws = await getWorkspace(setId);
  if (!can(ws, "documents.manage")) redirect(`/s/${setId}/resources/documents`);
  return (
    <div className="mx-auto max-w-[76rem]">
      <Link href={`/s/${setId}/resources/documents`} className="btn btn-quiet btn-sm mb-4">← All documents</Link>
      <PageHeader eyebrow={ws.set.name} title="Upload a document" description="Members of the set can view and download it." />
      <Card className="max-w-2xl">
        <FileUploadForm setId={setId} kind="document" categories={CATEGORIES} returnTo={`/s/${setId}/resources/documents`} />
      </Card>
    </div>
  );
}
