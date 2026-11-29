import { notFound } from "next/navigation";
import { CaptureStudio } from "@/components/capture-studio";
import { requireInspectionPage } from "@/lib/access";
import { live } from "@/lib/live";
import { getBundle } from "@/lib/store";

export const dynamic = "force-dynamic";

export const metadata = { title: "Captura" };

export default async function CapturePage({ params }: { params: Promise<{ id: string }> }) {
  await live();
  const { id } = await params;
  await requireInspectionPage(id, `/app/inspecao/${id}/captura`);
  const bundle = getBundle(id);
  if (!bundle) notFound();
  return <CaptureStudio inspectionId={bundle.inspection.id} title={bundle.inspection.title} />;
}
