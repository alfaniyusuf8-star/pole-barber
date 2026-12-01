"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { withMessage } from "@/lib/admin";
import { createAdminClient } from "@/lib/supabase/admin";

const PAGE = "/admin/loyalty";
function back(kind: "ok" | "err", message: string): never {
  redirect(withMessage(PAGE, kind, message));
}

const optionalInt = (min: number, max: number) =>
  z
    .string()
    .trim()
    .transform((v) => v.replace(/\D/g, ""))
    .transform((v) => (v === "" ? null : Number(v)))
    .refine((v) => v === null || (v >= min && v <= max), `Angka harus ${min}–${max}.`);

/** Owner toko memilih program loyalitas: stamp, poin & tier, atau keduanya. */
export async function saveLoyaltySettings(formData: FormData) {
  const ctx = await requireAdmin(PAGE);
  if (!ctx.isSuper) back("err", "Hanya owner toko yang bisa mengubah program loyalitas.");
  const parsed = z
    .object({
      stamps: z.boolean(),
      points: z.boolean(),
      goal: z.coerce.number().int().min(3, "Jumlah stamp minimal 3.").max(30, "Jumlah stamp maksimal 30."),
      label: z.string().trim().min(3, "Nama hadiah minimal 3 huruf.").max(60),
      percent: z.coerce.number().int().min(1).max(100, "Diskon maksimal 100%."),
      max: optionalInt(1000, 10_000_000),
      expiry: optionalInt(30, 730),
    })
    .safeParse({
      stamps: formData.get("stamps") === "on",
      points: formData.get("points") === "on",
      goal: formData.get("goal"),
      label: formData.get("label"),
      percent: formData.get("percent"),
      max: String(formData.get("max") ?? ""),
      expiry: String(formData.get("expiry") ?? ""),
    });
  if (!parsed.success) back("err", parsed.error.issues[0]?.message ?? "Data tidak valid.");
  const v = parsed.data;

  const admin = createAdminClient();
  const { error } = await admin
    .from("tenants")
    .update({
      loyalty_stamps_enabled: v.stamps,
      loyalty_points_enabled: v.points,
      stamp_goal: v.goal,
      stamp_reward_label: v.label,
      stamp_reward_percent: v.percent,
      stamp_reward_max: v.max,
      stamp_expiry_days: v.expiry,
    })
    .eq("id", ctx.tenantId);
  if (error) back("err", error.message);

  // Layanan yang menghasilkan stamp (checkbox earns_<serviceId>).
  const { data: services } = await admin.from("services").select("id").eq("tenant_id", ctx.tenantId);
  const on = (services ?? []).filter((s) => formData.get(`earns_${s.id}`) === "on").map((s) => s.id as string);
  const off = (services ?? []).filter((s) => !on.includes(s.id as string)).map((s) => s.id as string);
  if (on.length) await admin.from("services").update({ earns_stamp: true }).eq("tenant_id", ctx.tenantId).in("id", on);
  if (off.length)
    await admin.from("services").update({ earns_stamp: false }).eq("tenant_id", ctx.tenantId).in("id", off);

  revalidatePath("/", "layout");
  back("ok", "Program loyalitas tersimpan.");
}
