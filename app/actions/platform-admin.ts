"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePlatformAdmin } from "@/lib/platform-admin";
import { removeTenantDomain, vercelDomainsEnabled } from "@/lib/vercel-domains";
import { isPlanId } from "@/lib/plans";

function back(kind: "ok" | "err", message: string): never {
  redirect(`/admin?${kind}=${encodeURIComponent(message)}`);
}
const id = (formData: FormData, key = "id") => z.uuid().parse(String(formData.get(key) ?? ""));

/** Pembayaran sudah masuk ke rekening -> aktifkan / perpanjang paket. */
export async function confirmInvoiceAction(formData: FormData) {
  const { admin, id: adminId } = await requirePlatformAdmin();
  const { data, error } = await admin.rpc("confirm_subscription_invoice", {
    p_invoice: id(formData),
    p_admin: adminId,
  });
  if (error) back("err", error.message);
  const res = data as { removed_domain: string | null; tenant_id: string };
  if (res.removed_domain && vercelDomainsEnabled()) {
    await removeTenantDomain(res.removed_domain).catch(() => undefined);
  }
  revalidatePath("/", "layout");
  back("ok", "Pembayaran dikonfirmasi, paket toko aktif.");
}

export async function cancelInvoiceAction(formData: FormData) {
  const { admin } = await requirePlatformAdmin();
  const { error } = await admin
    .from("subscription_invoices")
    .update({
      status: "cancelled",
      note: String(formData.get("note") ?? "").slice(0, 200) || "Dibatalkan admin platform",
    })
    .eq("id", id(formData))
    .eq("status", "pending");
  if (error) back("err", error.message);
  back("ok", "Tagihan dibatalkan.");
}

/** Perpanjang trial (mis. klien butuh waktu lebih). */
export async function extendTrialAction(formData: FormData) {
  const { admin } = await requirePlatformAdmin();
  const days = z.coerce.number().int().min(1).max(60).parse(formData.get("days"));
  const tenantId = id(formData);
  const { data: t } = await admin.from("tenants").select("status, trial_ends_at").eq("id", tenantId).single();
  if (!t || t.status !== "trial") back("err", "Hanya toko berstatus trial yang bisa diperpanjang trial-nya.");
  const base = Math.max(Date.now(), t.trial_ends_at ? new Date(t.trial_ends_at as string).getTime() : 0);
  const { error } = await admin
    .from("tenants")
    .update({ trial_ends_at: new Date(base + days * 86_400_000).toISOString() })
    .eq("id", tenantId);
  if (error) back("err", error.message);
  back("ok", `Trial diperpanjang ${days} hari.`);
}

/** Nonaktifkan / aktifkan lagi toko secara manual. */
export async function setTenantSuspendedAction(formData: FormData) {
  const { admin } = await requirePlatformAdmin();
  const tenantId = id(formData);
  const suspend = formData.get("suspend") === "1";
  const { data: t } = await admin.from("tenants").select("trial_ends_at, paid_until").eq("id", tenantId).single();
  if (!t) back("err", "Toko tidak ditemukan.");
  const status = suspend ? "suspended" : t.paid_until ? "active" : t.trial_ends_at ? "trial" : "active";
  const { error } = await admin.from("tenants").update({ status }).eq("id", tenantId);
  if (error) back("err", error.message);
  back("ok", suspend ? "Toko dinonaktifkan." : "Toko diaktifkan kembali.");
}

/** Ubah paket langsung (mis. gratis untuk partner) tanpa tagihan. */
export async function setTenantPlanAction(formData: FormData) {
  const { admin } = await requirePlatformAdmin();
  const plan = String(formData.get("plan") ?? "");
  if (!isPlanId(plan)) back("err", "Paket tidak valid.");
  const tenantId = id(formData);
  const { data: t } = await admin.from("tenants").select("status").eq("id", tenantId).single();
  if (t?.status === "trial") back("err", "Toko masih trial: konfirmasi tagihan untuk mengaktifkan paket.");
  const { error } = await admin.from("tenants").update({ plan }).eq("id", tenantId);
  if (error) back("err", error.message);
  back("ok", `Paket diubah ke ${plan}.`);
}

export async function savePlatformSettingsAction(formData: FormData) {
  const { admin } = await requirePlatformAdmin();
  const v = z
    .object({
      bank_name: z.string().trim().max(40),
      bank_account: z.string().trim().max(40),
      bank_holder: z.string().trim().max(80),
      whatsapp: z.string().trim().max(20),
    })
    .safeParse(
      Object.fromEntries(
        ["bank_name", "bank_account", "bank_holder", "whatsapp"].map((k) => [k, String(formData.get(k) ?? "")]),
      ),
    );
  if (!v.success) back("err", "Data rekening tidak valid.");
  const { error } = await admin
    .from("platform_settings")
    .update({ ...v.data, updated_at: new Date().toISOString() })
    .eq("id", 1);
  if (error) back("err", error.message);
  back("ok", "Rekening & kontak platform tersimpan.");
}
