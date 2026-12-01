import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { roleHome } from "@/lib/safe-redirect";
import { currentTenantId } from "@/lib/tenant";
import type { Profile, UserRole } from "@/lib/types";

/**
 * User yang sedang login + keanggotaannya DI TOKO INI (atau null).
 * Role selalu dibaca per toko: admin toko A hanyalah customer di toko B.
 */
export const getSessionProfile = cache(async (): Promise<Profile | null> => {
  const tenantId = await currentTenantId();
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const uid = data?.claims?.sub;
  if (!uid) return null;
  const [{ data: profile }, { data: member }] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, email, full_name, phone, avatar_url, is_platform_admin, created_at")
      .eq("id", uid)
      .maybeSingle(),
    supabase
      .from("tenant_members")
      .select("role, branch_id, referral_code, referred_by, points_balance, lifetime_points")
      .eq("tenant_id", tenantId)
      .eq("profile_id", uid)
      .maybeSingle(),
  ]);
  if (!profile) return null;
  return {
    ...profile,
    tenant_id: tenantId,
    is_member: Boolean(member),
    role: (member?.role as UserRole | undefined) ?? "customer",
    branch_id: member?.branch_id ?? null,
    referral_code: member?.referral_code ?? null,
    referred_by: member?.referred_by ?? null,
    points_balance: member?.points_balance ?? 0,
    lifetime_points: member?.lifetime_points ?? 0,
  } as Profile;
});

/** Wajib login + role tertentu di toko ini; selain itu diarahkan ke login / beranda role-nya. */
export async function requireRole(roles: UserRole[], nextPath = "/"): Promise<Profile> {
  const profile = await getSessionProfile();
  if (!profile) redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  if (!roles.includes(profile.role)) redirect(roleHome(profile.role));
  return profile;
}

/**
 * Admin toko: branch_id null = owner (semua cabang toko ini), terisi = admin cabang.
 * Dipakai sebelum createAdminClient() supaya service role tidak pernah
 * dipakai tanpa verifikasi role di server. tenantId WAJIB dipakai untuk
 * membatasi setiap query service role.
 */
export async function requireAdmin(nextPath = "/admin") {
  const profile = await requireRole(["admin"], nextPath);
  return {
    profile,
    tenantId: profile.tenant_id,
    isSuper: profile.branch_id === null,
    scopeBranchId: profile.branch_id,
    canAccess(branchId: string | null | undefined) {
      return profile.branch_id === null || (branchId != null && branchId === profile.branch_id);
    },
  };
}
