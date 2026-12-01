"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient as createPlainClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { supabasePublishableKey, supabaseUrl } from "@/lib/env";
import { requestOrigin } from "@/lib/origin";
import { safeNext } from "@/lib/safe-redirect";
import { PREVIEW_QUERY, isValidSlug, normalizeHost } from "@/lib/tenant-host";
import { TRIAL_DAYS } from "@/lib/plans";
import { addTenantDomain, vercelDomainsEnabled } from "@/lib/vercel-domains";

export type SignupState = { error?: string; fields?: Record<string, string> } | null;

const RESERVED = new Set([
  "www",
  "app",
  "api",
  "admin",
  "platform",
  "dashboard",
  "mail",
  "smtp",
  "ftp",
  "static",
  "assets",
  "cdn",
  "img",
  "media",
  "auth",
  "login",
  "register",
  "daftar",
  "masuk",
  "help",
  "support",
  "blog",
  "docs",
  "status",
  "billing",
  "demo",
  "test",
  "dev",
  "staging",
  "root",
]);

const signupSchema = z.object({
  shop_name: z.string().trim().min(2, "Nama barbershop minimal 2 huruf.").max(60),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .refine((v) => isValidSlug(v), "Alamat hanya huruf kecil, angka, dan tanda minus (3–32 karakter).")
    .refine((v) => !RESERVED.has(v), "Alamat ini tidak bisa dipakai. Pilih yang lain."),
  full_name: z.string().trim().min(2, "Nama kamu minimal 2 huruf.").max(80),
  phone: z
    .string()
    .trim()
    .regex(/^[+0-9 ()-]{8,20}$/, "Nomor WhatsApp tidak valid."),
  email: z.email("Format email tidak valid.").transform((v) => v.toLowerCase()),
  password: z.string().min(8, "Password minimal 8 karakter."),
  city: z.string().trim().min(2, "Kota wajib diisi.").max(60),
  address: z.string().trim().min(5, "Alamat cabang wajib diisi.").max(200),
  timezone: z.enum(["Asia/Jakarta", "Asia/Makassar", "Asia/Jayapura"]),
});

/** Origin situs toko baru (subdomain di production, *.localhost di dev, ?toko= di pratinjau). */
async function tenantOrigin(slug: string): Promise<{ base: string; query: string }> {
  const root = normalizeHost(process.env.NEXT_PUBLIC_ROOT_DOMAIN);
  if (root) return { base: `https://${slug}.${root}`, query: "" };
  const origin = new URL(await requestOrigin());
  if (origin.hostname === "localhost") {
    return { base: `${origin.protocol}//${slug}.localhost${origin.port ? `:${origin.port}` : ""}`, query: "" };
  }
  return { base: origin.origin, query: `&${PREVIEW_QUERY}=${slug}` };
}

/** Daftar mandiri: akun owner + toko baru (trial Pro), lalu langsung masuk ke admin tokonya. */
export async function signupTenantAction(_prev: SignupState, formData: FormData): Promise<SignupState> {
  const raw = Object.fromEntries(
    ["shop_name", "slug", "full_name", "phone", "email", "password", "city", "address", "timezone"].map((k) => [
      k,
      String(formData.get(k) ?? ""),
    ]),
  );
  const { password: _pw, ...keep } = raw;
  void _pw;
  const parsed = signupSchema.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Data tidak valid.", fields: keep };
  const v = parsed.data;
  const fail = (error: string): SignupState => ({ error, fields: keep });

  const admin = createAdminClient();
  const { data: taken } = await admin.from("tenants").select("id").eq("slug", v.slug).maybeSingle();
  if (taken) return fail(`Alamat ${v.slug} sudah dipakai barbershop lain. Coba yang lain.`);
  const { data: claimed } = await admin.from("trial_claims").select("email").eq("email", v.email).maybeSingle();
  if (claimed) {
    return fail("Email ini sudah pernah memakai free trial. Hubungi kami untuk membuka toko berikutnya.");
  }

  // Akun lama (mis. pernah jadi pelanggan di toko lain) boleh dipakai, asal password-nya benar.
  let ownerId: string;
  let createdNow = false;
  const { data: existing } = await admin.from("profiles").select("id").ilike("email", v.email).maybeSingle();
  if (existing) {
    const plain = createPlainClient(supabaseUrl(), supabasePublishableKey(), {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const { error } = await plain.auth.signInWithPassword({ email: v.email, password: v.password });
    if (error) return fail("Email ini sudah punya akun. Masukkan password akun tersebut (atau pakai email lain).");
    ownerId = existing.id as string;
  } else {
    const { data, error } = await admin.auth.admin.createUser({
      email: v.email,
      password: v.password,
      email_confirm: true,
      user_metadata: { full_name: v.full_name, phone: v.phone },
    });
    if (error || !data.user) return fail(error?.message ?? "Gagal membuat akun.");
    ownerId = data.user.id;
    createdNow = true;
  }

  const { error: rpcError } = await admin.rpc("create_tenant_signup", {
    p_owner: ownerId,
    p_slug: v.slug,
    p_name: v.shop_name,
    p_branch_name: "Cabang Utama",
    p_city: v.city,
    p_address: v.address,
    p_phone: v.phone,
    p_timezone: v.timezone,
    p_trial_days: TRIAL_DAYS,
  });
  if (rpcError) {
    if (createdNow) await admin.auth.admin.deleteUser(ownerId);
    if (rpcError.message.includes("TRIAL_USED")) return fail("Email ini sudah pernah memakai free trial.");
    if (rpcError.message.includes("SLUG_TAKEN")) return fail(`Alamat ${v.slug} sudah dipakai. Coba yang lain.`);
    return fail(`Gagal membuat toko: ${rpcError.message}`);
  }

  // Subdomain toko didaftarkan satu per satu ke project Vercel supaya dapat sertifikat HTTPS sendiri
  // (wildcard *.domain hanya bisa ber-SSL kalau DNS dikelola Vercel). Gagal di sini tidak membatalkan pendaftaran.
  const rootDomain = normalizeHost(process.env.NEXT_PUBLIC_ROOT_DOMAIN);
  if (rootDomain && vercelDomainsEnabled()) {
    await addTenantDomain(`${v.slug}.${rootDomain}`).catch(() => undefined);
  }

  // Langsung masuk: magic link sekali pakai diverifikasi di domain toko (cookie sesi milik domain toko).
  const { base, query } = await tenantOrigin(v.slug);
  const { data: link } = await admin.auth.admin.generateLink({ type: "magiclink", email: v.email });
  const token = link?.properties?.hashed_token;
  if (!token) redirect(`${base}/login?info=toko-baru${query}`);
  redirect(
    `${base}/auth/confirm?token_hash=${encodeURIComponent(token)}&type=magiclink&next=%2Fadmin%3Fbaru%3D1${query}`,
  );
}

export type PlatformAuthState = { error?: string; email?: string } | null;

/** Login di domain platform (panel super admin). */
export async function platformSignInAction(_prev: PlatformAuthState, formData: FormData): Promise<PlatformAuthState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) return { error: "Email dan password wajib diisi.", email };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: "Email atau password salah.", email };
  redirect(safeNext(String(formData.get("next") ?? ""), "/admin"));
}

export async function platformSignOutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}
