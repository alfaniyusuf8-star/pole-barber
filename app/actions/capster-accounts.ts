"use server";

import { randomInt } from "node:crypto";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type CredentialState = {
  error?: string;
  success?: string;
  email?: string;
  password?: string;
} | null;

// Tanpa karakter yang mirip (0/O, 1/l/I) supaya mudah didiktekan ke capster.
const ALPHABET = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function generatePassword(length = 10) {
  let out = "";
  for (let i = 0; i < length; i++) out += ALPHABET[randomInt(ALPHABET.length)];
  return out;
}

const passwordSchema = z.string().min(8, "Password minimal 8 karakter.").max(72, "Password terlalu panjang.");

/** Capster milik toko ini + boleh diakses admin (owner / admin cabangnya). */
async function loadCapster(capsterId: unknown) {
  const ctx = await requireAdmin();
  const parsed = z.guid().safeParse(capsterId);
  if (!parsed.success) return { ctx, error: "Capster tidak valid." } as const;
  const admin = createAdminClient();
  const { data: capster } = await admin
    .from("capsters")
    .select("id, name, branch_id, profile_id")
    .eq("id", parsed.data)
    .eq("tenant_id", ctx.tenantId)
    .maybeSingle();
  if (!capster || !ctx.canAccess(capster.branch_id)) return { ctx, error: "Capster tidak ditemukan." } as const;
  return { ctx, admin, capster } as const;
}

/**
 * Admin membuat akun login untuk capster (email + password sementara).
 * Akun langsung aktif (tanpa email konfirmasi), ber-role capster di toko ini,
 * dan tertaut ke data capster. Password hanya ditampilkan sekali ke admin.
 */
export async function createCapsterAccountAction(_prev: CredentialState, formData: FormData): Promise<CredentialState> {
  const loaded = await loadCapster(formData.get("capster_id"));
  if ("error" in loaded) return { error: loaded.error };
  const { ctx, admin, capster } = loaded;
  if (capster.profile_id) return { error: "Capster ini sudah punya akun login." };

  const email = z.email().safeParse(
    String(formData.get("email") ?? "")
      .trim()
      .toLowerCase(),
  );
  if (!email.success) return { error: "Format email tidak valid." };
  const rawPassword = String(formData.get("password") ?? "").trim();
  const password = passwordSchema.safeParse(rawPassword || generatePassword());
  if (!password.success) return { error: password.error.issues[0]?.message ?? "Password tidak valid." };

  const { data: created, error } = await admin.auth.admin.createUser({
    email: email.data,
    password: password.data,
    email_confirm: true,
    // trigger handle_new_user -> profil + keanggotaan toko ini
    user_metadata: { full_name: capster.name, tenant_id: ctx.tenantId },
  });
  if (error || !created.user) {
    const msg = error?.message.toLowerCase() ?? "";
    if (msg.includes("already") || error?.code === "email_exists") {
      return { error: "Email ini sudah punya akun. Pakai “Tautkan akun yang sudah ada” di bawah." };
    }
    return { error: error?.message ?? "Gagal membuat akun." };
  }
  const uid = created.user.id;

  const { data: member } = await admin
    .from("tenant_members")
    .update({ role: "capster", branch_id: capster.branch_id, account_managed: true })
    .eq("tenant_id", ctx.tenantId)
    .eq("profile_id", uid)
    .select("profile_id");
  const { error: linkErr } = await admin
    .from("capsters")
    .update({ profile_id: uid })
    .eq("id", capster.id)
    .eq("tenant_id", ctx.tenantId)
    .is("profile_id", null);
  if (!member?.length || linkErr) {
    // Jangan tinggalkan akun yatim kalau penautan gagal.
    await admin.auth.admin.deleteUser(uid);
    return { error: linkErr?.message ?? "Gagal menautkan akun ke toko ini. Coba lagi." };
  }

  // Sengaja tanpa revalidatePath: kalau halaman langsung dirender ulang, form berubah
  // ke tampilan "tertaut" dan password sementara hilang sebelum sempat dicatat admin.
  // Tombol "Selesai" di UI yang me-refresh halaman.
  return {
    success: `Akun login untuk ${capster.name} sudah aktif.`,
    email: email.data,
    password: password.data,
  };
}

/** Reset password — hanya untuk akun yang dulu dibuat admin toko ini. */
export async function resetCapsterPasswordAction(_prev: CredentialState, formData: FormData): Promise<CredentialState> {
  const loaded = await loadCapster(formData.get("capster_id"));
  if ("error" in loaded) return { error: loaded.error };
  const { ctx, admin, capster } = loaded;
  if (!capster.profile_id) return { error: "Capster ini belum punya akun login." };

  const { data: member } = await admin
    .from("tenant_members")
    .select("account_managed")
    .eq("tenant_id", ctx.tenantId)
    .eq("profile_id", capster.profile_id)
    .maybeSingle();
  if (!member?.account_managed) {
    return {
      error:
        "Akun ini didaftarkan sendiri oleh capster, jadi password-nya hanya bisa diganti pemiliknya (menu Akun → Ganti password).",
    };
  }
  const password = generatePassword();
  const { data: user, error } = await admin.auth.admin.updateUserById(capster.profile_id, { password });
  if (error) return { error: error.message };
  return { success: `Password ${capster.name} di-reset.`, email: user.user?.email ?? undefined, password };
}

/** Semua user: ganti password sendiri (dipakai capster setelah menerima password sementara). */
export async function changeOwnPasswordAction(_prev: CredentialState, formData: FormData): Promise<CredentialState> {
  const parsed = z
    .object({ password: passwordSchema, confirm: z.string() })
    .refine((v) => v.password === v.confirm, { message: "Konfirmasi password tidak sama." })
    .safeParse({ password: formData.get("password"), confirm: formData.get("confirm") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Password tidak valid." };
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.sub) return { error: "Sesi habis. Masuk lagi dulu." };
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    if (error.message.toLowerCase().includes("different from the old"))
      return { error: "Password baru harus berbeda dari yang lama." };
    return { error: error.message };
  }
  return { success: "Password berhasil diganti." };
}
