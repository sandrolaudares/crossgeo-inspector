import { notFound } from "next/navigation";
import { PeriodMail } from "@/components/period-mail";
import { ReportView } from "@/components/report-view";
import { requireInspectionPage } from "@/lib/access";
import { live } from "@/lib/live";
import { getBundle } from "@/lib/store";

export const dynamic = "force-dynamic";

export const metadata = { title: "Relatório" };

export default async function ReportPage({ params }: { params: Promise<{ id: string }> }) {
  await live();
  const { id } = await params;
  await requireInspectionPage(id, `/app/inspecao/${id}/relatorio`);
  const bundle = getBundle(id);
  if (!bundle) notFound();
  if (id === "demo-obra" || id === "demo-infra") {
    return <PeriodMail inspectionId={id} title={bundle.inspection.title} showPunch={id === "demo-obra"} />;
  }
  return <ReportView bundle={bundle} shareToken={bundle.shareToken} />;
}
