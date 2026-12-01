import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

/** Email super admin platform tambahan dari env (dipisah koma). */
function envAdmins(): string[] {
  return (process.env.PLATFORM_ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

/** User login saat ini (di domain platform), atau null. */
export async function platformSession() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const uid = data?.claims?.sub;
  if (!uid) return null;
  const admin = createAdminClient();
  const { data: profile } = await admin
    .from("profiles")
    .select("id, email, full_name, is_platform_admin")
    .eq("id", uid)
    .maybeSingle();
  if (!profile) return null;
  const isAdmin = Boolean(profile.is_platform_admin) || envAdmins().includes(String(profile.email ?? "").toLowerCase());
  return { id: profile.id as string, email: profile.email as string, name: profile.full_name as string, isAdmin };
}

/** Wajib super admin platform. Panggil SEBELUM memakai service role di panel platform. */
export async function requirePlatformAdmin() {
  const s = await platformSession();
  if (!s) redirect("/masuk?next=/admin");
  if (!s.isAdmin) redirect("/masuk?error=bukan-admin");
  return { ...s, admin: createAdminClient() };
}
