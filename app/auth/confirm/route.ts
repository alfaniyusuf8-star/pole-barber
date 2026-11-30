import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { roleHome, safeNext } from "@/lib/safe-redirect";
import type { UserRole } from "@/lib/types";

// Konfirmasi email / magic link. Mendukung template "token_hash" (disarankan
// untuk SSR) maupun alur PKCE "?code=".
export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;
  const code = url.searchParams.get("code");
  const next = safeNext(url.searchParams.get("next"), "");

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
    return NextResponse.redirect(new URL("/login?error=confirm", url.origin));
  }

  const { data } = await supabase.auth.getClaims();
  let role: UserRole = "customer";
  if (data?.claims?.sub) {
    const { data: profile } = await supabase.from("profiles").select("role").eq("id", data.claims.sub).maybeSingle();
    role = (profile?.role as UserRole) ?? "customer";
  }
  return NextResponse.redirect(new URL(next || roleHome(role), url.origin));
}
