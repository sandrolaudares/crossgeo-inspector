import "server-only";
import { notFound, redirect } from "next/navigation";
import { currentUser } from "./auth";
import { getDb } from "./db";
import { shareMatches } from "./store";

type InspectionAccessRow = { userId: string | null; isDemo: number };

function accessRow(inspectionId: string) {
  return getDb()
    .prepare("SELECT user_id AS userId, is_demo AS isDemo FROM inspections WHERE id = ?")
    .get(inspectionId) as InspectionAccessRow | undefined;
}

export async function canReadInspection(inspectionId: string, share: string | null) {
  const row = accessRow(inspectionId);
  if (!row) return false;
  if (row.isDemo === 1) return true;
  if (share && shareMatches(share, inspectionId)) return true;
  const user = await currentUser();
  return user?.id === row.userId;
}

/**
 * Gate for the private pages under /app/inspecao/[id].
 * Demos stay public. Anyone else must be signed in (redirect to /entrar)
 * and must own the inspection (otherwise 404, so the id does not leak).
 * Public read-only access keeps going through /s/[token].
 */
export async function requireInspectionPage(inspectionId: string, path?: string) {
  const row = accessRow(inspectionId);
  if (!row) notFound();
  if (row.isDemo === 1) return;
  const user = await currentUser();
  if (!user) {
    const next = path ?? `/app/inspecao/${inspectionId}`;
    redirect(`/entrar?next=${encodeURIComponent(next)}`);
  }
  if (user.id !== row.userId) notFound();
}

/** True when the visitor may see the inspection title (metadata). */
export async function canSeeInspectionPage(inspectionId: string) {
  const row = accessRow(inspectionId);
  if (!row) return false;
  if (row.isDemo === 1) return true;
  const user = await currentUser();
  return Boolean(user && user.id === row.userId);
}
