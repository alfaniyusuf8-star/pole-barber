"use server";

import { randomInt } from "node:crypto";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { withMessage } from "@/lib/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { isPlanId, periodPrice } from "@/lib/plans";

const PAGE = "/admin/billing";
function back(kind: "ok" | "err", message: string): never {
  redirect(withMessage(PAGE, kind, message));
}

async function requireOwner() {
  const ctx = await requireAdmin(PAGE);
  if (!ctx.isSuper) back("err", "Hanya owner toko yang bisa mengurus langganan.");
  return ctx;
}

/** Owner memilih paket & lama bayar -> tagihan dengan kode unik 3 digit untuk transfer. */
export async function createInvoiceAction(formData: FormData) {
  const ctx = await requireOwner();
  const plan = String(formData.get("plan") ?? "");
  const months = Number(formData.get("months"));
  if (!isPlanId(plan)) back("err", "Pilih paket dulu.");
  const amount = periodPrice(plan, months);
  if (!amount) back("err", "Lama langganan tidak valid.");

  const admin = createAdminClient();
  await admin
    .from("subscription_invoices")
    .update({ status: "cancelled", note: "Diganti tagihan baru" })
    .eq("tenant_id", ctx.tenantId)
    .eq("status", "pending");

  const uniqueCode = randomInt(101, 1000);
  const now = new Date();
  const number = `INV-${now.toISOString().slice(2, 10).replace(/-/g, "")}-${randomInt(0, 36 ** 4)
    .toString(36)
    .toUpperCase()
    .padStart(4, "0")}`;
  const { error } = await admin.from("subscription_invoices").insert({
    tenant_id: ctx.tenantId,
    number,
    plan,
    months,
    amount,
    unique_code: uniqueCode,
    total: amount + uniqueCode,
  });
  if (error) back("err", error.message);
  revalidatePath(PAGE);
  back("ok", "Tagihan dibuat. Transfer sesuai nominal (termasuk 3 digit terakhir).");
}

export async function claimInvoiceAction() {
  const ctx = await requireOwner();
  const admin = createAdminClient();
  const { error } = await admin
    .from("subscription_invoices")
    .update({ claimed_at: new Date().toISOString() })
    .eq("tenant_id", ctx.tenantId)
    .eq("status", "pending");
  if (error) back("err", error.message);
  back("ok", "Terima kasih! Pembayaran akan dicek dan paket aktif setelah dana masuk (biasanya kurang dari 1×24 jam).");
}

export async function cancelInvoiceAction() {
  const ctx = await requireOwner();
  const admin = createAdminClient();
  await admin
    .from("subscription_invoices")
    .update({ status: "cancelled", note: "Dibatalkan owner" })
    .eq("tenant_id", ctx.tenantId)
    .eq("status", "pending");
  back("ok", "Tagihan dibatalkan.");
}
