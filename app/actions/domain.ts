"use server";

import { PLANS, subscriptionState } from "@/lib/plans";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { withMessage } from "@/lib/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { normalizeCustomDomain, normalizeHost } from "@/lib/tenant-host";
import {
  VercelApiError,
  addTenantDomain,
  getTenantDomainStatus,
  removeTenantDomain,
  vercelDomainsEnabled,
} from "@/lib/vercel-domains";

const PAGE = "/admin/domain";
function back(kind: "ok" | "err", message: string): never {
  redirect(withMessage(PAGE, kind, message));
}

/** Hanya owner toko (admin tanpa cabang) yang boleh mengubah domain. */
async function requireOwner() {
  const ctx = await requireAdmin(PAGE);
  if (!ctx.isSuper) back("err", "Hanya owner toko yang bisa mengatur domain.");
  if (!vercelDomainsEnabled()) back("err", "Fitur domain sendiri belum diaktifkan oleh pengelola platform.");
  return ctx;
}

function friendlyVercelError(e: unknown): string {
  if (!(e instanceof VercelApiError)) return "Gagal menghubungi Vercel. Coba lagi sebentar lagi.";
  const text = `${e.code ?? ""} ${e.message}`.toLowerCase();
  if (e.status === 409 || text.includes("already")) {
    return "Domain ini masih terpasang di project/akun Vercel lain. Lepas dulu di sana, lalu coba lagi.";
  }
  if (e.status === 400) return "Domain tidak valid menurut Vercel. Cek lagi penulisannya.";
  if (e.status === 401 || e.status === 403) return "Token Vercel platform tidak valid. Hubungi pengelola platform.";
  return e.message;
}

export async function connectCustomDomain(formData: FormData) {
  const ctx = await requireOwner();
  const domain = normalizeCustomDomain(String(formData.get("domain") ?? ""));
  if (!domain) back("err", "Tulis nama domain saja, mis. kingsbarber.com atau booking.kingsbarber.com.");
  const root = normalizeHost(process.env.NEXT_PUBLIC_ROOT_DOMAIN);
  if ((root && (domain === root || domain.endsWith(`.${root}`))) || domain.endsWith(".vercel.app")) {
    back("err", "Itu alamat bawaan platform. Masukkan domain milik barbershop kamu sendiri.");
  }

  const admin = createAdminClient();
  const { data: tenant } = await admin
    .from("tenants")
    .select("custom_domain, status, plan, trial_ends_at, paid_until")
    .eq("id", ctx.tenantId)
    .single();
  if (tenant?.custom_domain) back("err", "Hapus domain yang lama dulu sebelum memasang domain baru.");
  if (!tenant || !PLANS[subscriptionState(tenant).plan].customDomain) {
    back("err", "Domain sendiri tersedia mulai paket Pro. Upgrade di menu Langganan.");
  }
  const { data: taken } = await admin
    .from("tenants")
    .select("id")
    .eq("custom_domain", domain)
    .neq("id", ctx.tenantId)
    .maybeSingle();
  if (taken) back("err", "Domain ini sudah dipakai barbershop lain di platform.");

  try {
    await addTenantDomain(domain);
  } catch (e) {
    back("err", friendlyVercelError(e));
  }
  const { error } = await admin
    .from("tenants")
    .update({ custom_domain: domain, custom_domain_verified_at: null })
    .eq("id", ctx.tenantId);
  if (error) {
    await removeTenantDomain(domain).catch(() => undefined);
    back("err", error.message.includes("duplicate") ? "Domain ini sudah dipakai barbershop lain." : error.message);
  }
  revalidatePath(PAGE);
  back("ok", `${domain} ditambahkan. Pasang record DNS di bawah, lalu klik “Cek ulang”.`);
}

export async function checkCustomDomain() {
  const ctx = await requireOwner();
  const admin = createAdminClient();
  const { data: tenant } = await admin.from("tenants").select("custom_domain").eq("id", ctx.tenantId).single();
  const domain = tenant?.custom_domain as string | null;
  if (!domain) back("err", "Belum ada domain yang dipasang.");
  let ok = false;
  try {
    const status = await getTenantDomainStatus(domain, true);
    ok = status.verified && !status.misconfigured;
  } catch (e) {
    back("err", friendlyVercelError(e));
  }
  await admin
    .from("tenants")
    .update({ custom_domain_verified_at: ok ? new Date().toISOString() : null })
    .eq("id", ctx.tenantId);
  revalidatePath(PAGE);
  if (ok) back("ok", `${domain} aktif! Website toko sekarang bisa dibuka di https://${domain}`);
  back("err", "DNS belum mengarah ke platform. Perubahan DNS bisa butuh beberapa menit sampai 24 jam.");
}

export async function removeCustomDomain() {
  const ctx = await requireOwner();
  const admin = createAdminClient();
  const { data: tenant } = await admin.from("tenants").select("custom_domain").eq("id", ctx.tenantId).single();
  const domain = tenant?.custom_domain as string | null;
  if (!domain) back("err", "Belum ada domain yang dipasang.");
  try {
    await removeTenantDomain(domain);
  } catch (e) {
    back("err", friendlyVercelError(e));
  }
  await admin.from("tenants").update({ custom_domain: null, custom_domain_verified_at: null }).eq("id", ctx.tenantId);
  revalidatePath(PAGE);
  back("ok", `${domain} dilepas. Website tetap bisa dibuka lewat alamat bawaan.`);
}
