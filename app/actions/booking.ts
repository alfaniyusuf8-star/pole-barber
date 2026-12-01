"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { currentTenantId } from "@/lib/tenant";

export type BookingActionState = {
  error?: string;
  slotTaken?: boolean;
  needLogin?: boolean;
} | null;

const uuid = z.guid();

const createSchema = z.object({
  branch_id: uuid,
  service_id: uuid,
  capster_id: z.union([uuid, z.literal("")]),
  scheduled_at: z.iso.datetime({ offset: true }),
  notes: z.string().max(300).optional(),
  voucher_id: z.union([uuid, z.literal("")]).optional(),
});

export async function createBookingAction(_prev: BookingActionState, formData: FormData): Promise<BookingActionState> {
  const parsed = createSchema.safeParse({
    branch_id: formData.get("branch_id"),
    service_id: formData.get("service_id"),
    capster_id: formData.get("capster_id") ?? "",
    scheduled_at: formData.get("scheduled_at"),
    notes: String(formData.get("notes") ?? "").slice(0, 300),
    voucher_id: String(formData.get("voucher_id") ?? ""),
  });
  if (!parsed.success) return { error: "Data booking belum lengkap. Ulangi pilihan jam." };

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims?.sub) return { error: "Sesi kamu habis. Masuk lagi untuk konfirmasi.", needLogin: true };
  const { data: branch } = await supabase
    .from("branches")
    .select("id")
    .eq("id", parsed.data.branch_id)
    .eq("tenant_id", await currentTenantId())
    .maybeSingle();
  if (!branch) return { error: "Cabang tidak ditemukan di barbershop ini." };

  const { data, error } = await supabase.rpc("create_booking", {
    p_branch_id: parsed.data.branch_id,
    p_service_id: parsed.data.service_id,
    p_capster_id: parsed.data.capster_id || null,
    p_scheduled_at: parsed.data.scheduled_at,
    p_notes: parsed.data.notes || null,
  });
  if (error) {
    return { error: error.message, slotTaken: error.code === "P0409" };
  }
  const created = data as { id: string; booking_code: string };
  let voucherFailed = false;
  if (parsed.data.voucher_id) {
    const { error: vErr } = await supabase.rpc("redeem_voucher", {
      p_booking_id: created.id,
      p_voucher_id: parsed.data.voucher_id,
    });
    voucherFailed = Boolean(vErr);
  }
  revalidatePath("/account");
  redirect(`/booking/${created.booking_code}?baru=1${voucherFailed ? "&voucher=gagal" : ""}`);
}

export async function cancelBookingAction(formData: FormData) {
  const id = uuid.safeParse(formData.get("booking_id"));
  const code = String(formData.get("booking_code") ?? "");
  if (!id.success) return;
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_booking", {
    p_booking_id: id.data,
    p_reason: String(formData.get("reason") ?? "") || null,
  });
  const back = code ? `/booking/${encodeURIComponent(code)}` : "/account";
  if (error) redirect(`${back}?err=${encodeURIComponent(error.message)}`);
  revalidatePath("/account");
  redirect(`${back}?batal=1`);
}
