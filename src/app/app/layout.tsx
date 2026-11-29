import { AppHeader } from "@/components/shell";
import { currentUser } from "@/lib/auth";
import { live } from "@/lib/live";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await live();
  const user = await currentUser();
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <AppHeader userName={user?.name ?? null} />
      <div className="flex-1">{children}</div>
    </div>
  );
}
