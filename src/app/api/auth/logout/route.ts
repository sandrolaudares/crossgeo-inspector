import { cookies } from "next/headers";
import { closeSession } from "@/lib/accounts";
import { USER_COOKIE } from "@/lib/auth";

export async function POST() {
  const jar = await cookies();
  closeSession(jar.get(USER_COOKIE)?.value);
  jar.set(USER_COOKIE, "", { httpOnly: true, path: "/", maxAge: 0 });
  return Response.json({ ok: true });
}
