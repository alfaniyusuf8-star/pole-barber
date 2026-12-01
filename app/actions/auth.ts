"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { roleHome, safeNext } from "@/lib/safe-redirect";
import { authEmailOrigin, currentTenantId, getCurrentTenant } from "@/lib/tenant";
import type { UserRole } from "@/lib/types";

export type AuthState = { error?: string; success?: string; fields?: Record<string, string> } | null;

const loginSchema = z.object({
  email: z.email("Format email tidak valid."),
  password: z.string().min(1, "Password wajib diisi."),
  next: z.string().optional(),
});

const ALREADY_REGISTERED =
  "Email sudah terdaftar (bisa dari barbershop lain di platform ini). Silakan masuk dengan password yang sama.";

function mapAuthError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("invalid login credentials")) return "Email atau password salah.";
  if (m.includes("email not confirmed")) return "Email belum dikonfirmasi. Cek inbox kamu.";
  if (m.includes("already registered") || m.includes("already been registered")) return ALREADY_REGISTERED;
  if (m.includes("password should be")) return "Password minimal 8 karakter.";
  if (m.includes("rate limit")) return "Terlalu banyak percobaan. Coba lagi sebentar.";
  return message;
}

export async function signInAction(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const parsed = loginSchema.safeParse({
    email: String(formData.get("email") ?? "").trim(),
    password: String(formData.get("password") ?? ""),
    next: String(formData.get("next") ?? ""),
  });
  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Data tidak valid.",
      fields: { email: String(formData.get("email") ?? "") },
    };
  }

  const tenantId = await currentTenantId();
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });
  if (error || !data.user) {
    return { error: mapAuthError(error?.message ?? "Gagal masuk."), fields: { email: parsed.data.email } };
  }

  // Satu akun untuk semua toko: login pertama kali di toko ini -> otomatis jadi customer-nya.
  // Role yang sudah ada (admin/capster) tidak diubah.
  const { data: member } = await supabase.rpc("join_tenant", { p_tenant_id: tenantId });
  const role = ((member as { role?: UserRole } | null)?.role ?? "customer") as UserRole;
  redirect(safeNext(parsed.data.next, roleHome(role)));
}

const registerSchema = z.object({
  full_name: z.string().trim().min(2, "Nama minimal 2 huruf.").max(80),
  phone: z
    .string()
    .trim()
    .regex(/^[+0-9 ()-]{8,20}$/, "Nomor HP tidak valid."),
  email: z.email("Format email tidak valid."),
  password: z.string().min(8, "Password minimal 8 karakter."),
  referral_code: z
    .string()
    .trim()
    .max(12)
    .optional()
    .transform((v) => (v ? v.toUpperCase() : undefined)),
  next: z.string().optional(),
});

export async function signUpAction(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const raw = {
    full_name: String(formData.get("full_name") ?? ""),
    phone: String(formData.get("phone") ?? ""),
    email: String(formData.get("email") ?? "").trim(),
    password: String(formData.get("password") ?? ""),
    referral_code: String(formData.get("referral_code") ?? ""),
    next: String(formData.get("next") ?? ""),
  };
  const fields = { full_name: raw.full_name, phone: raw.phone, email: raw.email, referral_code: raw.referral_code };
  const parsed = registerSchema.safeParse(raw);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Data tidak valid.", fields };
  }

  const tenantId = await currentTenantId();
  const supabase = await createClient();
  if (parsed.data.referral_code) {
    const { data: valid } = await supabase.rpc("check_referral_code", {
      p_tenant_id: tenantId,
      p_code: parsed.data.referral_code,
    });
    if (!valid) return { error: "Kode referral tidak ditemukan. Kosongkan jika tidak punya.", fields };
  }

  const next = safeNext(parsed.data.next, "");
  const { origin, returnToCustomDomain } = await authEmailOrigin(await getCurrentTenant());
  const confirmParams = new URLSearchParams();
  if (next) confirmParams.set("next", next);
  if (returnToCustomDomain) confirmParams.set("kembali", "1");
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: {
        full_name: parsed.data.full_name,
        phone: parsed.data.phone,
        referral_code: parsed.data.referral_code ?? null,
        // trigger handle_new_user -> otomatis jadi customer toko ini
        tenant_id: tenantId,
      },
      emailRedirectTo: `${origin}/auth/confirm${confirmParams.size ? `?${confirmParams}` : ""}`,
    },
  });
  if (error) return { error: mapAuthError(error.message), fields };

  // Supabase mengembalikan user tanpa identities bila email sudah terdaftar (anti-enumerasi).
  if (data.user && data.user.identities && data.user.identities.length === 0) {
    return { error: ALREADY_REGISTERED, fields };
  }

  if (data.session) {
    redirect(next || "/account");
  }
  return {
    success: `Akun dibuat. Kami mengirim link konfirmasi ke ${parsed.data.email} — buka link itu untuk mulai booking.`,
  };
}

export async function signOutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}
