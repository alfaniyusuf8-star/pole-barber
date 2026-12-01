import "server-only";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { safeNext } from "@/lib/safe-redirect";
import { addDays, dateInTz, zonedTimeToUtc } from "@/lib/time";
import type { Branch } from "@/lib/types";

export type SP = Record<string, string | string[] | undefined>;
export const spStr = (sp: SP, key: string) => (typeof sp[key] === "string" ? (sp[key] as string) : undefined);

/**
 * Konteks admin: verifikasi role (server), klien service-role, dan cakupan cabang.
 * Owner toko bisa memilih ?branch=slug; admin cabang selalu terkunci ke cabangnya.
 * Service role melewati RLS -> SETIAP query wajib dibatasi ctx.tenantId / branchIds.
 */
export async function getAdminScope(sp: SP = {}) {
  const ctx = await requireAdmin();
  const admin = createAdminClient();
  const { data } = await admin.from("branches").select("*").eq("tenant_id", ctx.tenantId).order("sort_order");
  const all = (data ?? []) as Branch[];
  const branches = ctx.isSuper ? all : all.filter((b) => b.id === ctx.scopeBranchId);
  const requested = spStr(sp, "branch");
  const selected = ctx.isSuper ? (branches.find((b) => b.slug === requested) ?? null) : (branches[0] ?? null);
  const scopeBranches = selected ? [selected] : branches;
  return {
    ...ctx,
    admin,
    branches,
    selected,
    branchIds: scopeBranches.map((b) => b.id),
    scopeBranches,
  };
}

/** Rentang UTC untuk "tanggal" lokal yang mencakup semua cabang dalam scope. */
export function scopeDayRange(date: string, branches: Branch[]) {
  const tzs = branches.length ? Array.from(new Set(branches.map((b) => b.timezone))) : ["Asia/Jakarta"];
  const starts = tzs.map((tz) => zonedTimeToUtc(date, "00:00", tz).getTime());
  const ends = tzs.map((tz) => zonedTimeToUtc(addDays(date, 1), "00:00", tz).getTime());
  return { start: new Date(Math.min(...starts)), end: new Date(Math.max(...ends)) };
}

export function scopeToday(branches: Branch[]) {
  return dateInTz(new Date(), branches[0]?.timezone ?? "Asia/Jakarta");
}

export function backPath(formData: FormData, fallback: string) {
  return safeNext(String(formData.get("_back") ?? ""), fallback);
}

export function withMessage(path: string, kind: "ok" | "err", message: string) {
  const url = new URL(path, "http://local");
  url.searchParams.delete("ok");
  url.searchParams.delete("err");
  url.searchParams.set(kind, message);
  return `${url.pathname}${url.search}${url.hash}`;
}
