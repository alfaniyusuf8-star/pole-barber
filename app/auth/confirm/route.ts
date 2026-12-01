import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { roleHome, safeNext } from "@/lib/safe-redirect";
import { currentTenantId, getCurrentTenant } from "@/lib/tenant";
import type { UserRole } from "@/lib/types";
import { requestOrigin } from "@/lib/origin";

// Konfirmasi email / magic link. Mendukung template "token_hash" (disarankan
// untuk SSR) maupun alur PKCE "?code=".
export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;
  const code = url.searchParams.get("code");
  const next = safeNext(url.searchParams.get("next"), "");

  // Origin yang dilihat browser (request.url bisa berisi host internal server).
  const origin = await requestOrigin();
  const supabase = await createClient();
  let ok = false;
  if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    ok = !error;
  } else if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    ok = !error;
  }

  if (!ok) {
    return NextResponse.redirect(new URL("/login?error=confirm", origin));
  }

  // Daftar dari domain sendiri toko: konfirmasi lewat subdomain, lalu kembali ke domain toko.
  if (url.searchParams.get("kembali") === "1") {
    const tenant = await getCurrentTenant();
    if (tenant.custom_domain) {
      const target = new URL(`https://${tenant.custom_domain}/login`);
      target.searchParams.set("info", "terkonfirmasi");
      if (next) target.searchParams.set("next", next);
      return NextResponse.redirect(target);
    }
  }

  const { data } = await supabase.auth.getClaims();
  let role: UserRole = "customer";
  if (data?.claims?.sub) {
    const { data: member } = await supabase.rpc("join_tenant", { p_tenant_id: await currentTenantId() });
    role = ((member as { role?: UserRole } | null)?.role as UserRole) ?? "customer";
  }
  return NextResponse.redirect(new URL(next || roleHome(role), origin));
}
