import Link from "next/link";
import { redirect } from "next/navigation";
import { can, getWorkspace } from "@/lib/workspace";
import { Card, PageHeader } from "@/components/ui";
import { FileUploadForm } from "@/components/resources/file-upload-form";

export const metadata = { title: "Upload a statement" };
export const dynamic = "force-dynamic";

const KINDS = [
  { value: "monthly", label: "Monthly report" },
  { value: "bank", label: "Bank statement" },
  { value: "quarterly", label: "Quarterly report" },
  { value: "annual", label: "Annual report" },
  { value: "audit", label: "Audit report" },
  { value: "budget", label: "Budget" },
  { value: "receipt", label: "Receipt" },
  { value: "invoice", label: "Invoice" },
  { value: "other", label: "Other" },
];

export default async function UploadStatementPage({ params }: { params: Promise<{ setId: string }> }) {
  const { setId } = await params;
  const ws = await getWorkspace(setId);
  if (!can(ws, "finance.statements")) redirect(`/s/${setId}/finances/reports`);
  return (
    <div className="mx-auto max-w-[76rem]">
      <Link href={`/s/${setId}/finances/reports`} className="btn btn-quiet btn-sm mb-4">← Reports</Link>
      <PageHeader eyebrow={ws.set.name} title="Upload a statement" description="Bank statements, monthly reports and auditor letters. Published files are visible to all members." />
      <Card className="max-w-2xl">
        <FileUploadForm setId={setId} kind="statement" categories={KINDS} returnTo={`/s/${setId}/finances/reports`} />
      </Card>
    </div>
  );
}
