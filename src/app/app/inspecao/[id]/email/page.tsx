import { notFound } from "next/navigation";
import { PeriodMail } from "@/components/period-mail";
import { requireInspectionPage } from "@/lib/access";
import { live } from "@/lib/live";
import { getBundle } from "@/lib/store";

export const dynamic = "force-dynamic";
export const metadata = { title: "E-mail do período" };

export default async function EmailPreviewPage({ params }: { params: Promise<{ id: string }> }) {
  await live();
  const { id } = await params;
  await requireInspectionPage(id, `/app/inspecao/${id}/email`);
  const bundle = getBundle(id);
  if (!bundle) notFound();
  return <PeriodMail inspectionId={id} title={bundle.inspection.title} showPunch={id === "demo-obra"} />;
}
