"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export type CheckinState =
  { error: string } | { ok: true; queue: number | null; already: boolean; name: string; code: string } | null;

export async function checkinAction(_prev: CheckinState, formData: FormData): Promise<CheckinState> {
  const ref = z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9-]{6,64}$/)
    .safeParse(formData.get("ref"));
  if (!ref.success) return { error: "Kode / token tidak valid." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("checkin_booking", { p_ref: ref.data });
  if (error) return { error: error.message };
  const r = data as { queue_number: number | null; already: boolean; customer_name: string; booking_code: string };
  revalidatePath("/admin/bookings");
  return { ok: true, queue: r.queue_number, already: r.already, name: r.customer_name, code: r.booking_code };
}
