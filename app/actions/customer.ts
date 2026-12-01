"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { currentTenantId } from "@/lib/tenant";
import { zonedTimeToUtc } from "@/lib/time";

export type FormState = { error?: string; success?: string } | null;

const id = z.guid();

async function requireUser() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return { supabase, uid: (data?.claims?.sub as string | undefined) ?? null };
}

// ---------------------------------------------------------------- membership
export async function requestMembershipAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = z
    .object({
      tier_id: id,
      branch_id: id,
      payment_method: z.enum(["transfer", "qris", "cash"]),
      payment_reference: z.string().trim().max(120).optional(),
    })
    .safeParse({
      tier_id: formData.get("tier_id"),
      branch_id: formData.get("branch_id"),
      payment_method: formData.get("payment_method"),
      payment_reference: String(formData.get("payment_reference") ?? ""),
    });
  if (!parsed.success) return { error: "Lengkapi pilihan tier, cabang, dan metode bayar." };

  const { supabase, uid } = await requireUser();
  if (!uid) redirect("/login?next=/membership");
  const { data: branch } = await supabase
    .from("branches")
    .select("id")
    .eq("id", parsed.data.branch_id)
    .eq("tenant_id", await currentTenantId())
    .maybeSingle();
  if (!branch) return { error: "Cabang tidak ditemukan di barbershop ini." };
  const { error } = await supabase.rpc("request_membership", {
    p_tier_id: parsed.data.tier_id,
    p_branch_id: parsed.data.branch_id,
    p_payment_method: parsed.data.payment_method,
    p_payment_reference: parsed.data.payment_reference || null,
  });
  if (error) return { error: error.message };
  revalidatePath("/membership");
  revalidatePath("/account");
  return { success: "Permintaan terkirim. Admin cabang akan mengonfirmasi setelah pembayaran diterima." };
}

export async function cancelMembershipRequestAction(formData: FormData) {
  const parsed = id.safeParse(formData.get("membership_id"));
  if (!parsed.success) return;
  const { supabase } = await requireUser();
  await supabase.rpc("cancel_my_membership_request", { p_membership_id: parsed.data });
  revalidatePath("/membership");
  revalidatePath("/account");
}

// ---------------------------------------------------------------- home service
const homeSchema = z.object({
  branch_id: id,
  service_id: id,
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pilih tanggal."),
  time: z.string().regex(/^\d{2}:\d{2}$/, "Pilih jam."),
  people_count: z.coerce.number().int().min(1).max(10),
  address: z.string().trim().min(10, "Alamat terlalu singkat, lengkapi detailnya.").max(400),
  address_note: z.string().trim().max(200).optional(),
  contact_name: z.string().trim().min(2, "Nama kontak wajib diisi.").max(80),
  contact_phone: z
    .string()
    .trim()
    .regex(/^[+0-9 ()-]{8,20}$/, "Nomor HP tidak valid."),
  customer_note: z.string().trim().max(300).optional(),
});

export async function requestHomeServiceAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = homeSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Data belum lengkap." };

  const { supabase, uid } = await requireUser();
  if (!uid) redirect("/login?next=/home-service");

  const { data: branch } = await supabase
    .from("branches")
    .select("timezone")
    .eq("id", parsed.data.branch_id)
    .eq("tenant_id", await currentTenantId())
    .maybeSingle();
  if (!branch) return { error: "Cabang tidak ditemukan." };
  const preferredAt = zonedTimeToUtc(parsed.data.date, parsed.data.time, branch.timezone as string).toISOString();

  const { data, error } = await supabase.rpc("request_home_service", {
    p_branch_id: parsed.data.branch_id,
    p_service_id: parsed.data.service_id,
    p_preferred_at: preferredAt,
    p_address: parsed.data.address,
    p_contact_name: parsed.data.contact_name,
    p_contact_phone: parsed.data.contact_phone,
    p_people_count: parsed.data.people_count,
    p_address_note: parsed.data.address_note || null,
    p_customer_note: parsed.data.customer_note || null,
  });
  if (error) return { error: error.message };
  revalidatePath("/account");
  redirect(`/account?hs=${(data as { request_code: string }).request_code}#home-service`);
}

export async function cancelHomeServiceAction(formData: FormData) {
  const parsed = id.safeParse(formData.get("request_id"));
  if (!parsed.success) return;
  const { supabase } = await requireUser();
  await supabase.rpc("cancel_my_home_service", { p_id: parsed.data });
  revalidatePath("/account");
}

// ---------------------------------------------------------------- profil
export async function updateProfileAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = z
    .object({
      full_name: z.string().trim().min(2, "Nama minimal 2 huruf.").max(80),
      phone: z
        .string()
        .trim()
        .regex(/^[+0-9 ()-]{8,20}$/, "Nomor HP tidak valid.")
        .or(z.literal("")),
    })
    .safeParse({ full_name: formData.get("full_name"), phone: formData.get("phone") ?? "" });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Data tidak valid." };

  const { supabase, uid } = await requireUser();
  if (!uid) redirect("/login?next=/account");
  const { error } = await supabase
    .from("profiles")
    .update({ full_name: parsed.data.full_name, phone: parsed.data.phone || null })
    .eq("id", uid);
  if (error) return { error: error.message };
  revalidatePath("/account");
  return { success: "Profil tersimpan." };
}
