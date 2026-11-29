import { connection } from "next/server";
import { headers } from "next/headers";

export async function live() {
  await connection();
}

export async function requestOrigin() {
  await live();
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:4317";
  const forwarded = h.get("x-forwarded-proto");
  const proto =
    forwarded ?? (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
  return `${proto}://${host}`;
}
