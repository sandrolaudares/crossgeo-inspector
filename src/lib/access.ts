import "server-only";
import { currentUser } from "./auth";
import { getDb } from "./db";
import { shareMatches } from "./store";

export async function canReadInspection(inspectionId: string, share: string | null) {
  const row = getDb()
    .prepare("SELECT user_id AS userId, is_demo AS isDemo FROM inspections WHERE id = ?")
    .get(inspectionId) as { userId: string | null; isDemo: number } | undefined;
  if (!row) return false;
  if (row.isDemo === 1) return true;
  if (share && shareMatches(share, inspectionId)) return true;
  const user = await currentUser();
  return user?.id === row.userId;
}
