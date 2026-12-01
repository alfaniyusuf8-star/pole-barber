import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSessionProfile } from "@/lib/auth";
import { currentTenantId } from "@/lib/tenant";
import { parseSite, type SiteSettings } from "@/lib/site";

export const SITE_PREVIEW_COOKIE = "pb_site_preview";

/**
 * Tampilan website toko untuk request ini. Pratinjau draft hanya untuk admin
 * toko ini yang menyalakan mode pratinjau (cookie berisi id toko).
 */
export const getSite = cache(async (): Promise<{ site: SiteSettings; preview: boolean }> => {
  const tenantId = await currentTenantId();
  const jar = await cookies();
  if (jar.get(SITE_PREVIEW_COOKIE)?.value === tenantId) {
    const profile = await getSessionProfile();
    if (profile?.role === "admin" && profile.branch_id === null) {
      const { data } = await createAdminClient()
        .from("site_settings")
        .select("draft")
        .eq("tenant_id", tenantId)
        .maybeSingle();
      return { site: parseSite(data?.draft), preview: true };
    }
  }
  const supabase = await createClient();
  const { data } = await supabase.from("site_settings").select("published").eq("tenant_id", tenantId).maybeSingle();
  return { site: parseSite(data?.published), preview: false };
});
