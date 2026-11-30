import "server-only";
import { headers } from "next/headers";

/** Origin request saat ini (bekerja di preview & production Vercel). */
export async function requestOrigin(): Promise<string> {
  const h = await headers();
  const host = (h.get("x-forwarded-host") ?? h.get("host"))?.split(",")[0]?.trim();
  if (host) {
    const forwarded = h.get("x-forwarded-proto")?.split(",")[0]?.trim();
    const proto = forwarded ?? (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
    return `${proto}://${host}`;
  }
  return process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
}
