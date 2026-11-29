import { notFound } from "next/navigation";
import { PublicBar } from "@/components/shell";
import { ReportView } from "@/components/report-view";
import { live } from "@/lib/live";
import { getBundleByShare } from "@/lib/store";

export const dynamic = "force-dynamic";

export const metadata = { title: "Anexo de vistoria" };

export default async function SharedReportPage({ params }: { params: Promise<{ token: string }> }) {
  await live();
  const { token } = await params;
  const bundle = getBundleByShare(token);
  if (!bundle) notFound();
  return (
    <div className="flex flex-1 flex-col bg-white">
      <div className="no-print">
        <PublicBar />
      </div>
      <ReportView bundle={bundle} shareToken={token} />
    </div>
  );
}
