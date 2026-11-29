import { notFound } from "next/navigation";
import { PublicBar } from "@/components/shell";
import { Workspace } from "@/components/workspace";
import { live, requestOrigin } from "@/lib/live";
import { getBundleByShare } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const bundle = getBundleByShare(token);
  return { title: bundle ? `${bundle.inspection.title} · compartilhado` : "Link" };
}

export default async function SharePage({ params }: { params: Promise<{ token: string }> }) {
  await live();
  const { token } = await params;
  const bundle = getBundleByShare(token);
  if (!bundle) notFound();
  const origin = await requestOrigin();
  return (
    <div className="flex flex-1 flex-col">
      <PublicBar />
      <Workspace bundle={bundle} readOnly origin={origin} shareToken={token} />
    </div>
  );
}
