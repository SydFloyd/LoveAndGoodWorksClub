import Link from "next/link";
import { notFound } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { dateField, issueDate } from "@/lib/prayer-lists";
import { PrintPdf } from "@/components/PrintPdf";

export default async function PrintPage({ params }: { params: Promise<{ date: string }> }) {
  await requireMember();
  const date = dateField.safeParse((await params).date);
  if (!date.success) notFound();
  return (
    <section className="print-view">
      <div className="print-tools stack">
        <Link href={`/prayer?list=${date.data}`}>← Back to prayer list</Link>
        <h1>{issueDate(date.data)}</h1>
      </div>
      <PrintPdf url={`/prayer/${date.data}/pdf`} />
    </section>
  );
}
