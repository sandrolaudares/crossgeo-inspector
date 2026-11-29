import { redirect } from "next/navigation";
import { NewInspectionForm } from "@/components/new-inspection-form";
import { currentUser } from "@/lib/auth";
import { live } from "@/lib/live";

export const dynamic = "force-dynamic";

export const metadata = { title: "Nova vistoria" };

export default async function NewInspectionPage({
  searchParams,
}: {
  searchParams: Promise<{ modulo?: string }>;
}) {
  await live();
  if (!(await currentUser())) redirect("/cadastro");
  const params = await searchParams;
  return <NewInspectionForm initialModule={params.modulo} />;
}
