import type { Tenant } from "@/lib/types";

/** "POLE BARBER CO." + short "POLE" -> ["POLE", "BARBER CO"] untuk logo. */
export function brandParts(t: Pick<Tenant, "name" | "short_name">): { short: string; rest: string } {
  const name = t.name.trim();
  const short = (t.short_name || name.split(/\s+/)[0] || name).trim();
  const rest = name.toUpperCase().startsWith(short.toUpperCase())
    ? name.slice(short.length).trim().replace(/\.$/, "")
    : "";
  return { short, rest };
}
