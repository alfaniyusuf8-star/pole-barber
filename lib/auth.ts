import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { roleHome } from "@/lib/safe-redirect";
import type { Profile, UserRole } from "@/lib/types";

/** Profil user yang sedang login (atau null). Di-cache per request. */
export const getSessionProfile = cache(async (): Promise<Profile | null> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const uid = data?.claims?.sub;
  if (!uid) return null;
  const { data: profile } = await supabase
    .from("profiles")
    .select(
      "id, email, full_name, phone, avatar_url, role, branch_id, referral_code, referred_by, points_balance, lifetime_points, created_at",
    )
    .eq("id", uid)
    .maybeSingle();
  return (profile as Profile | null) ?? null;
});

/** Wajib login + role tertentu; selain itu diarahkan ke login / beranda role-nya. */
export async function requireRole(roles: UserRole[], nextPath = "/"): Promise<Profile> {
  const profile = await getSessionProfile();
  if (!profile) redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  if (!roles.includes(profile.role)) redirect(roleHome(profile.role));
  return profile;
}

/**
 * Admin: branch_id null = super admin (semua cabang), terisi = admin cabang.
 * Dipakai sebelum createAdminClient() supaya service role tidak pernah
 * dipakai tanpa verifikasi role di server.
 */
export async function requireAdmin(nextPath = "/admin") {
  const profile = await requireRole(["admin"], nextPath);
  return {
    profile,
    isSuper: profile.branch_id === null,
    scopeBranchId: profile.branch_id,
    canAccess(branchId: string | null | undefined) {
      return profile.branch_id === null || (branchId != null && branchId === profile.branch_id);
    },
  };
}
