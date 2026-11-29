import "server-only";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";
import { getDb } from "./db";

export const ADMIN_COOKIE = "cgi_admin";
export const USER_COOKIE = "cgi_user";

export type SessionUser = {
  id: string;
  name: string;
  company: string;
  email: string;
  phone: string;
};

export function passwordConfigured() {
  return Boolean(process.env.ADMIN_PASSWORD);
}

export function expectedAdminSession() {
  const password = process.env.ADMIN_PASSWORD ?? "";
  return createHmac("sha256", password).update("crossgeo-inspector-admin-v1").digest("hex");
}

export function checkPassword(given: string) {
  const expected = process.env.ADMIN_PASSWORD ?? "";
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  if (!expected || a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function hashesEqual(given: string, expected: string) {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export async function isAdmin() {
  if (!passwordConfigured()) return false;
  const jar = await cookies();
  return hashesEqual(jar.get(ADMIN_COOKIE)?.value ?? "", expectedAdminSession());
}

export function hashSecret(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

export async function currentUser(): Promise<SessionUser | null> {
  const jar = await cookies();
  const raw = jar.get(USER_COOKIE)?.value;
  if (!raw) return null;
  const row = getDb()
    .prepare(
      `SELECT u.id, u.name, u.company, u.email, u.phone
       FROM user_sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ? AND s.expires_at > ? AND u.email_verified_at IS NOT NULL`,
    )
    .get(hashSecret(raw), new Date().toISOString()) as SessionUser | undefined;
  return row ?? null;
}

export async function requireUser() {
  const user = await currentUser();
  if (!user) {
    return {
      user: null,
      error: Response.json({ error: "Entre com sua conta para continuar." }, { status: 401 }),
    };
  }
  return { user, error: null };
}

export function userOwnsInspection(userId: string, inspectionId: string) {
  const row = getDb()
    .prepare("SELECT user_id AS userId, is_demo AS isDemo FROM inspections WHERE id = ?")
    .get(inspectionId) as { userId: string | null; isDemo: number } | undefined;
  if (!row || row.isDemo === 1) return false;
  return row.userId === userId;
}

export async function requireOwner(inspectionId: string) {
  const gate = await requireUser();
  if (gate.error || !gate.user) return gate.error;
  if (!userOwnsInspection(gate.user.id, inspectionId)) {
    return Response.json({ error: "Esta vistoria não é da sua conta." }, { status: 403 });
  }
  return null;
}

export function newSecret() {
  return randomBytes(24).toString("base64url");
}
