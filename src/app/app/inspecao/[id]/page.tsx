import { notFound } from "next/navigation";
import { ArenaDashboard } from "@/components/arena-dashboard";
import { InfraStudio } from "@/components/infra-studio";
import { Workspace } from "@/components/workspace";
import { canSeeInspectionPage, requireInspectionPage } from "@/lib/access";
import { listAnnotations, type StoredAnnotation } from "@/lib/annotations";
import { live, requestOrigin } from "@/lib/live";
import { getBundle } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(await canSeeInspectionPage(id))) return { title: "Vistoria" };
  const bundle = getBundle(id);
  return { title: bundle?.inspection.title ?? "Vistoria" };
}

export default async function InspectionPage({ params }: { params: Promise<{ id: string }> }) {
  await live();
  const { id } = await params;
  await requireInspectionPage(id);
  const bundle = getBundle(id);
  if (!bundle) notFound();
  if (id === "demo-obra") return <ArenaDashboard />;
  if (id === "demo-infra") {
    const annotations = listAnnotations({ inspectionId: "demo-infra" }).map(toViewer);
    return <InfraStudio annotations={annotations} />;
  }
  const origin = await requestOrigin();
  return <Workspace bundle={bundle} readOnly={false} origin={origin} />;
}

function toViewer(item: StoredAnnotation) {
  const marked = item.targets.find((target) => target.mark && target.markKind);
  return {
    id: item.id,
    sequenceId: item.sequenceId ?? "",
    category: item.category,
    severity: item.severity,
    note: item.note,
    assignee: item.assignee,
    dueOn: item.dueOn ?? "",
    targetIds: item.targets.map((target) => target.id),
    mark: marked?.mark && marked.markKind ? { kind: marked.markKind, ...marked.mark } : null,
  };
}
