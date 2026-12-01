"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { backPath, withMessage } from "@/lib/admin";
import { slugify } from "@/lib/format";
import { zonedTimeToUtc } from "@/lib/time";

const id = z.guid();
const str = (fd: FormData, key: string) => String(fd.get(key) ?? "").trim();
const optStr = (fd: FormData, key: string) => str(fd, key) || null;
const bool = (fd: FormData, key: string) => fd.get(key) === "on" || fd.get(key) === "true";
const int = (fd: FormData, key: string, fallback = 0) => {
  const n = Number(String(fd.get(key) ?? "").replace(/[^\d-]/g, ""));
  return Number.isFinite(n) && String(fd.get(key) ?? "").trim() !== "" ? Math.trunc(n) : fallback;
};

function done(formData: FormData, fallback: string, kind: "ok" | "err", message: string): never {
  redirect(withMessage(backPath(formData, fallback), kind, message));
}

/** Pesan error DB yang ramah. FK komposit menolak data yang menyilang toko. */
function dbError(message: string, duplicate: string) {
  if (message.includes("duplicate")) return duplicate;
  if (message.includes("foreign key")) return "Data cabang / layanan / capster tidak valid untuk toko ini.";
  return message;
}

// CATATAN KEAMANAN: createAdminClient() melewati RLS. Setiap query di file ini
// WAJIB dibatasi .eq("tenant_id", ctx.tenantId) (atau insert dengan tenant_id
// eksplisit) supaya admin toko A tidak pernah bisa menyentuh data toko B.

// =====================================================================
// BOOKING (lewat RPC dengan sesi admin -> validasi bisnis tetap di DB)
// =====================================================================
export async function adminBookingOp(formData: FormData) {
  await requireAdmin();
  const op = str(formData, "op");
  const bookingId = id.safeParse(formData.get("booking_id"));
  if (!bookingId.success) done(formData, "/admin/bookings", "err", "Booking tidak valid.");
  const supabase = await createClient();
  let result: { error: { message: string } | null; data: unknown };
  switch (op) {
    case "checkin":
      result = await supabase.rpc("checkin_booking", { p_ref: str(formData, "booking_code") });
      break;
    case "start":
      result = await supabase.rpc("start_booking", { p_booking_id: bookingId.data });
      break;
    case "finish":
      result = await supabase.rpc("finish_booking", { p_booking_id: bookingId.data });
      break;
    case "cancel":
      result = await supabase.rpc("cancel_booking", {
        p_booking_id: bookingId.data,
        p_reason: optStr(formData, "reason"),
      });
      break;
    case "no_show":
      result = await supabase.rpc("mark_no_show", { p_booking_id: bookingId.data });
      break;
    default:
      done(formData, "/admin/bookings", "err", "Aksi tidak dikenal.");
  }
  revalidatePath("/admin");
  if (result.error) done(formData, "/admin/bookings", "err", result.error.message);
  const d = (result.data ?? {}) as Record<string, unknown>;
  const label: Record<string, string> = {
    checkin: `Check-in berhasil · antrian #${String(d.queue_number ?? "")}`,
    start: "Timer dimulai.",
    finish: `Selesai · +${String(d.points_awarded ?? 0)} poin`,
    cancel: "Booking dibatalkan.",
    no_show: "Ditandai tidak datang.",
  };
  done(formData, "/admin/bookings", "ok", label[op] ?? "Berhasil.");
}

export async function adminAddWalkIn(formData: FormData) {
  await requireAdmin();
  const parsed = z
    .object({
      branch_id: id,
      service_id: id,
      capster_id: z.union([id, z.literal("")]),
      name: z.string().min(2),
      phone: z.string(),
    })
    .safeParse({
      branch_id: formData.get("branch_id"),
      service_id: formData.get("service_id"),
      capster_id: str(formData, "capster_id"),
      name: str(formData, "name"),
      phone: str(formData, "phone"),
    });
  if (!parsed.success) done(formData, "/admin/bookings", "err", "Lengkapi cabang, layanan, dan nama customer.");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("add_walk_in", {
    p_service_id: parsed.data.service_id,
    p_customer_name: parsed.data.name,
    p_customer_phone: parsed.data.phone || null,
    p_capster_id: parsed.data.capster_id || null,
    p_branch_id: parsed.data.branch_id,
  });
  if (error) done(formData, "/admin/bookings", "err", error.message);
  revalidatePath("/admin");
  done(formData, "/admin/bookings", "ok", `Walk-in masuk antrian #${(data as { queue_number: number }).queue_number}.`);
}

// =====================================================================
// CABANG
// =====================================================================
export async function saveBranch(formData: FormData) {
  const ctx = await requireAdmin();
  const branchId = optStr(formData, "id");
  if (!branchId && !ctx.isSuper)
    done(formData, "/admin/branches", "err", "Hanya owner toko yang bisa menambah cabang.");
  if (branchId && !ctx.canAccess(branchId)) done(formData, "/admin/branches", "err", "Tidak diizinkan.");

  const name = str(formData, "name");
  const row = {
    name,
    slug: slugify(str(formData, "slug") || name),
    address: str(formData, "address"),
    city: str(formData, "city"),
    phone: optStr(formData, "phone"),
    maps_url: optStr(formData, "maps_url"),
    timezone: str(formData, "timezone") || "Asia/Jakarta",
    open_time: str(formData, "open_time") || "10:00",
    close_time: str(formData, "close_time") || "21:00",
    slot_minutes: int(formData, "slot_minutes", 30),
    home_service_enabled: bool(formData, "home_service_enabled"),
    home_service_fee: Math.max(0, int(formData, "home_service_fee", 0)),
    is_active: bool(formData, "is_active"),
    sort_order: int(formData, "sort_order", 0),
  };
  if (name.length < 2) done(formData, "/admin/branches", "err", "Nama cabang wajib diisi.");
  if (row.close_time <= row.open_time) done(formData, "/admin/branches", "err", "Jam tutup harus setelah jam buka.");

  const admin = createAdminClient();
  const { data: saved, error } = branchId
    ? await admin.from("branches").update(row).eq("id", branchId).eq("tenant_id", ctx.tenantId).select("id")
    : await admin
        .from("branches")
        .insert({ ...row, tenant_id: ctx.tenantId })
        .select("id");
  if (error) done(formData, "/admin/branches", "err", dbError(error.message, "Slug sudah dipakai cabang lain."));
  if (!saved?.length) done(formData, "/admin/branches", "err", "Cabang tidak ditemukan.");
  revalidatePath("/", "layout");
  done(formData, "/admin/branches", "ok", `Cabang ${name} tersimpan.`);
}

// =====================================================================
// LAYANAN + HARGA PER CABANG
// =====================================================================
export async function saveService(formData: FormData) {
  const ctx = await requireAdmin();
  const serviceId = optStr(formData, "id");
  const branchId = optStr(formData, "branch_id");
  if (!ctx.isSuper && branchId !== ctx.scopeBranchId) {
    done(formData, "/admin/services", "err", "Admin cabang hanya bisa mengelola layanan eksklusif cabangnya.");
  }
  const admin = createAdminClient();
  if (serviceId) {
    const { data: existing } = await admin
      .from("services")
      .select("branch_id")
      .eq("id", serviceId)
      .eq("tenant_id", ctx.tenantId)
      .maybeSingle();
    if (!existing) done(formData, "/admin/services", "err", "Layanan tidak ditemukan.");
    if (!ctx.isSuper && existing.branch_id !== ctx.scopeBranchId)
      done(formData, "/admin/services", "err", "Layanan global hanya bisa diubah owner toko.");
  }
  const name = str(formData, "name");
  if (name.length < 2) done(formData, "/admin/services", "err", "Nama layanan wajib diisi.");
  const row = {
    name,
    slug: slugify(str(formData, "slug") || name),
    branch_id: branchId,
    description: str(formData, "description"),
    category: slugify(str(formData, "category") || "haircut"),
    duration_min: Math.min(240, Math.max(10, int(formData, "duration_min", 30))),
    base_price: Math.max(0, int(formData, "base_price", 0)),
    home_service_available: bool(formData, "home_service_available"),
    is_active: bool(formData, "is_active"),
    sort_order: int(formData, "sort_order", 0),
  };
  const { error } = serviceId
    ? await admin.from("services").update(row).eq("id", serviceId).eq("tenant_id", ctx.tenantId)
    : await admin.from("services").insert({ ...row, tenant_id: ctx.tenantId });
  if (error) done(formData, "/admin/services", "err", dbError(error.message, "Slug layanan sudah dipakai."));
  revalidatePath("/", "layout");
  done(formData, "/admin/services", "ok", `Layanan ${name} tersimpan.`);
}

/** Matriks harga: field price_<branchId>, home_<branchId>, avail_<branchId>. Kosong = pakai harga dasar. */
export async function saveBranchPrices(formData: FormData) {
  const ctx = await requireAdmin();
  const serviceId = id.safeParse(formData.get("service_id"));
  if (!serviceId.success) done(formData, "/admin/services", "err", "Layanan tidak valid.");
  const admin = createAdminClient();
  const { data: tenantBranches } = await admin.from("branches").select("id").eq("tenant_id", ctx.tenantId);
  const own = new Set((tenantBranches ?? []).map((b) => b.id as string));
  const branchIds = formData
    .getAll("branch_ids")
    .map(String)
    .filter((b) => own.has(b) && ctx.canAccess(b));
  const { data: service } = await admin
    .from("services")
    .select("base_price")
    .eq("id", serviceId.data)
    .eq("tenant_id", ctx.tenantId)
    .maybeSingle();
  if (!service) done(formData, "/admin/services", "err", "Layanan tidak ditemukan.");
  for (const branchId of branchIds) {
    const priceRaw = str(formData, `price_${branchId}`);
    const homeRaw = str(formData, `home_${branchId}`);
    const available = bool(formData, `avail_${branchId}`);
    if (!priceRaw && !homeRaw && available) {
      await admin
        .from("branch_service_prices")
        .delete()
        .eq("tenant_id", ctx.tenantId)
        .eq("branch_id", branchId)
        .eq("service_id", serviceId.data);
      continue;
    }
    const price = priceRaw ? Number(priceRaw.replace(/\D/g, "")) : service.base_price;
    const { error } = await admin.from("branch_service_prices").upsert({
      tenant_id: ctx.tenantId,
      branch_id: branchId,
      service_id: serviceId.data,
      price,
      home_service_price: homeRaw ? Number(homeRaw.replace(/\D/g, "")) : null,
      is_available: available,
    });
    if (error) done(formData, "/admin/services", "err", dbError(error.message, error.message));
  }
  revalidatePath("/", "layout");
  done(formData, "/admin/services", "ok", "Harga per cabang tersimpan.");
}

// =====================================================================
// CAPSTER
// =====================================================================
export async function saveCapster(formData: FormData) {
  const ctx = await requireAdmin();
  const capsterId = optStr(formData, "id");
  const branchId = str(formData, "branch_id");
  if (!ctx.canAccess(branchId)) done(formData, "/admin/capsters", "err", "Tidak diizinkan untuk cabang ini.");
  const admin = createAdminClient();
  if (capsterId) {
    const { data: existing } = await admin
      .from("capsters")
      .select("branch_id")
      .eq("id", capsterId)
      .eq("tenant_id", ctx.tenantId)
      .maybeSingle();
    if (!existing || !ctx.canAccess(existing.branch_id)) done(formData, "/admin/capsters", "err", "Tidak diizinkan.");
  }
  const name = str(formData, "name");
  if (name.length < 2) done(formData, "/admin/capsters", "err", "Nama capster wajib diisi.");
  const row = {
    name,
    slug: slugify(str(formData, "slug") || name),
    branch_id: branchId,
    bio: str(formData, "bio"),
    specialties: str(formData, "specialties")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 8),
    instagram: optStr(formData, "instagram")?.replace(/^@/, "") ?? null,
    photo_url: optStr(formData, "photo_url"),
    years_experience: Math.max(0, int(formData, "years_experience", 0)),
    accepts_home_service: bool(formData, "accepts_home_service"),
    is_active: bool(formData, "is_active"),
    sort_order: int(formData, "sort_order", 0),
  };
  const { error } = capsterId
    ? await admin.from("capsters").update(row).eq("id", capsterId).eq("tenant_id", ctx.tenantId)
    : await admin.from("capsters").insert({ ...row, tenant_id: ctx.tenantId });
  if (error) done(formData, "/admin/capsters", "err", dbError(error.message, "Slug capster sudah dipakai."));
  // jaga konsistensi cabang akun capster yang tertaut
  if (capsterId) {
    const { data: c } = await admin
      .from("capsters")
      .select("profile_id")
      .eq("id", capsterId)
      .eq("tenant_id", ctx.tenantId)
      .maybeSingle();
    if (c?.profile_id)
      await admin
        .from("tenant_members")
        .update({ branch_id: branchId })
        .eq("tenant_id", ctx.tenantId)
        .eq("profile_id", c.profile_id)
        .eq("role", "capster");
  }
  revalidatePath("/", "layout");
  done(formData, "/admin/capsters", "ok", `Capster ${name} tersimpan.`);
}

export async function linkCapsterAccount(formData: FormData) {
  const ctx = await requireAdmin();
  const capsterId = id.safeParse(formData.get("capster_id"));
  const email = str(formData, "email").toLowerCase();
  if (!capsterId.success || !email.includes("@"))
    done(formData, "/admin/capsters", "err", "Isi email akun yang valid.");
  const admin = createAdminClient();
  const { data: capster } = await admin
    .from("capsters")
    .select("id, branch_id, name")
    .eq("id", capsterId.data)
    .eq("tenant_id", ctx.tenantId)
    .maybeSingle();
  if (!capster || !ctx.canAccess(capster.branch_id))
    done(formData, "/admin/capsters", "err", "Capster tidak ditemukan.");
  const { data: profile } = await admin.from("profiles").select("id").ilike("email", email).maybeSingle();
  if (!profile)
    done(formData, "/admin/capsters", "err", `Belum ada akun dengan email ${email}. Minta capster daftar dulu.`);
  const { data: member } = await admin
    .from("tenant_members")
    .select("role")
    .eq("tenant_id", ctx.tenantId)
    .eq("profile_id", profile.id)
    .maybeSingle();
  if (member?.role === "admin") done(formData, "/admin/capsters", "err", "Akun admin tidak bisa dijadikan capster.");
  const { data: linkedElsewhere } = await admin
    .from("capsters")
    .select("id, tenant_id")
    .eq("profile_id", profile.id)
    .maybeSingle();
  if (linkedElsewhere && linkedElsewhere.tenant_id !== ctx.tenantId)
    done(formData, "/admin/capsters", "err", "Akun ini sudah tertaut sebagai capster di barbershop lain.");
  if (!member) {
    const { error: joinErr } = await admin.rpc("ensure_member", { p_tenant: ctx.tenantId, p_profile: profile.id });
    if (joinErr) done(formData, "/admin/capsters", "err", joinErr.message);
  }
  await admin.from("capsters").update({ profile_id: null }).eq("tenant_id", ctx.tenantId).eq("profile_id", profile.id);
  const { error } = await admin
    .from("capsters")
    .update({ profile_id: profile.id })
    .eq("id", capster.id)
    .eq("tenant_id", ctx.tenantId);
  if (error) done(formData, "/admin/capsters", "err", error.message);
  await admin
    .from("tenant_members")
    .update({ role: "capster", branch_id: capster.branch_id })
    .eq("tenant_id", ctx.tenantId)
    .eq("profile_id", profile.id);
  revalidatePath("/admin/capsters");
  done(formData, "/admin/capsters", "ok", `${email} sekarang login sebagai capster ${capster.name}.`);
}

export async function unlinkCapsterAccount(formData: FormData) {
  const ctx = await requireAdmin();
  const capsterId = id.safeParse(formData.get("capster_id"));
  if (!capsterId.success) done(formData, "/admin/capsters", "err", "Capster tidak valid.");
  const admin = createAdminClient();
  const { data: capster } = await admin
    .from("capsters")
    .select("id, branch_id, profile_id")
    .eq("id", capsterId.data)
    .eq("tenant_id", ctx.tenantId)
    .maybeSingle();
  if (!capster || !ctx.canAccess(capster.branch_id)) done(formData, "/admin/capsters", "err", "Tidak diizinkan.");
  if (capster.profile_id) {
    await admin
      .from("tenant_members")
      .update({ role: "customer", branch_id: null })
      .eq("tenant_id", ctx.tenantId)
      .eq("profile_id", capster.profile_id)
      .eq("role", "capster");
  }
  await admin.from("capsters").update({ profile_id: null }).eq("id", capster.id).eq("tenant_id", ctx.tenantId);
  revalidatePath("/admin/capsters");
  done(formData, "/admin/capsters", "ok", "Akun dilepas dari capster (kembali jadi customer).");
}

export async function adminSetCapsterStatus(formData: FormData) {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_capster_status", {
    p_status: str(formData, "status"),
    p_capster_id: str(formData, "capster_id"),
  });
  if (error) done(formData, "/admin/capsters", "err", error.message);
  revalidatePath("/admin");
  done(formData, "/admin/capsters", "ok", "Status capster diperbarui.");
}

// =====================================================================
// HOME SERVICE
// =====================================================================
export async function homeServiceOp(formData: FormData) {
  await requireAdmin();
  const requestId = id.safeParse(formData.get("request_id"));
  const op = str(formData, "op");
  if (!requestId.success) done(formData, "/admin/home-service", "err", "Request tidak valid.");
  let scheduledAt: string | null = null;
  const date = str(formData, "date");
  const time = str(formData, "time");
  const tz = str(formData, "timezone") || "Asia/Jakarta";
  if (/^\d{4}-\d{2}-\d{2}$/.test(date) && /^\d{2}:\d{2}$/.test(time)) {
    scheduledAt = zonedTimeToUtc(date, time, tz).toISOString();
  }
  const totalRaw = str(formData, "total_price");
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_home_service", {
    p_id: requestId.data,
    p_action: op,
    p_capster_id: optStr(formData, "capster_id"),
    p_scheduled_at: scheduledAt,
    p_total_price: totalRaw ? Number(totalRaw.replace(/\D/g, "")) : null,
    p_admin_note: optStr(formData, "admin_note"),
  });
  if (error) done(formData, "/admin/home-service", "err", error.message);
  revalidatePath("/admin");
  const labels: Record<string, string> = {
    confirm: "Request dikonfirmasi.",
    assign: "Capster ditugaskan.",
    on_the_way: "Status: capster OTW.",
    complete: "Home service selesai, poin masuk.",
    cancel: "Request dibatalkan.",
  };
  done(formData, "/admin/home-service", "ok", labels[op] ?? "Tersimpan.");
}

// =====================================================================
// MEMBERSHIP & TIER
// =====================================================================
export async function membershipDecision(formData: FormData) {
  await requireAdmin();
  const membershipId = id.safeParse(formData.get("membership_id"));
  if (!membershipId.success) done(formData, "/admin/memberships", "err", "Data tidak valid.");
  const approve = str(formData, "decision") === "approve";
  const supabase = await createClient();
  const { error } = await supabase.rpc("confirm_membership", {
    p_membership_id: membershipId.data,
    p_approve: approve,
    p_admin_note: optStr(formData, "admin_note"),
  });
  if (error) done(formData, "/admin/memberships", "err", error.message);
  revalidatePath("/admin");
  done(formData, "/admin/memberships", "ok", approve ? "Membership diaktifkan." : "Permintaan ditolak.");
}

export async function saveTier(formData: FormData) {
  const ctx = await requireAdmin();
  if (!ctx.isSuper) done(formData, "/admin/memberships", "err", "Hanya owner toko yang bisa mengubah tier.");
  const tierId = id.safeParse(formData.get("id"));
  if (!tierId.success) done(formData, "/admin/memberships", "err", "Tier tidak valid.");
  const multiplier = Number(str(formData, "point_multiplier").replace(",", "."));
  const admin = createAdminClient();
  const { error } = await admin
    .from("membership_tiers")
    .update({
      name: str(formData, "name"),
      min_points: Math.max(0, int(formData, "min_points", 0)),
      price: Math.max(0, int(formData, "price", 0)),
      duration_days: Math.max(1, int(formData, "duration_days", 30)),
      discount_percent: Math.min(100, Math.max(0, int(formData, "discount_percent", 0))),
      point_multiplier: Number.isFinite(multiplier) && multiplier > 0 ? multiplier : 1,
      perks: str(formData, "perks")
        .split("\n")
        .map((p) => p.trim())
        .filter(Boolean),
      is_active: bool(formData, "is_active"),
    })
    .eq("id", tierId.data)
    .eq("tenant_id", ctx.tenantId);
  if (error) done(formData, "/admin/memberships", "err", error.message);
  revalidatePath("/", "layout");
  done(formData, "/admin/memberships", "ok", "Tier tersimpan.");
}

// =====================================================================
// LOOKBOOK
// =====================================================================
export async function saveLookbookItem(formData: FormData) {
  const ctx = await requireAdmin();
  const itemId = optStr(formData, "id");
  const branchId = str(formData, "branch_id");
  if (!ctx.canAccess(branchId)) done(formData, "/admin/lookbook", "err", "Tidak diizinkan untuk cabang ini.");
  const title = str(formData, "title");
  if (title.length < 2) done(formData, "/admin/lookbook", "err", "Judul wajib diisi.");
  const admin = createAdminClient();
  if (itemId) {
    const { data: existing } = await admin
      .from("lookbook_items")
      .select("branch_id")
      .eq("id", itemId)
      .eq("tenant_id", ctx.tenantId)
      .maybeSingle();
    if (!existing || !ctx.canAccess(existing.branch_id)) done(formData, "/admin/lookbook", "err", "Tidak diizinkan.");
  }
  const row = {
    title,
    branch_id: branchId,
    capster_id: optStr(formData, "capster_id"),
    category: slugify(str(formData, "category") || "fade"),
    image_url: optStr(formData, "image_url"),
    description: str(formData, "description"),
    is_featured: bool(formData, "is_featured"),
    is_published: bool(formData, "is_published"),
    sort_order: int(formData, "sort_order", 0),
  };
  const { error } = itemId
    ? await admin.from("lookbook_items").update(row).eq("id", itemId).eq("tenant_id", ctx.tenantId)
    : await admin.from("lookbook_items").insert({ ...row, tenant_id: ctx.tenantId });
  if (error) done(formData, "/admin/lookbook", "err", dbError(error.message, error.message));
  revalidatePath("/", "layout");
  done(formData, "/admin/lookbook", "ok", `"${title}" tersimpan.`);
}

export async function deleteLookbookItem(formData: FormData) {
  const ctx = await requireAdmin();
  const itemId = id.safeParse(formData.get("id"));
  if (!itemId.success) done(formData, "/admin/lookbook", "err", "Item tidak valid.");
  const admin = createAdminClient();
  const { data: existing } = await admin
    .from("lookbook_items")
    .select("branch_id")
    .eq("id", itemId.data)
    .eq("tenant_id", ctx.tenantId)
    .maybeSingle();
  if (!existing || !ctx.canAccess(existing.branch_id)) done(formData, "/admin/lookbook", "err", "Tidak diizinkan.");
  await admin.from("lookbook_items").delete().eq("id", itemId.data).eq("tenant_id", ctx.tenantId);
  revalidatePath("/", "layout");
  done(formData, "/admin/lookbook", "ok", "Item dihapus.");
}

// =====================================================================
// PENGGUNA & ROLE (owner toko) — role berlaku per toko (tenant_members)
// =====================================================================
export async function setUserRole(formData: FormData) {
  const ctx = await requireAdmin();
  if (!ctx.isSuper) done(formData, "/admin/users", "err", "Hanya owner toko yang bisa mengubah role.");
  const userId = id.safeParse(formData.get("user_id"));
  const role = z.enum(["customer", "capster", "admin"]).safeParse(formData.get("role"));
  if (!userId.success || !role.success) done(formData, "/admin/users", "err", "Data tidak valid.");
  if (userId.data === ctx.profile.id) done(formData, "/admin/users", "err", "Tidak bisa mengubah role akunmu sendiri.");
  const branchId = optStr(formData, "branch_id");
  const admin = createAdminClient();
  if (role.data === "capster" && !branchId) done(formData, "/admin/users", "err", "Capster wajib punya cabang.");
  const { data: updated, error } = await admin
    .from("tenant_members")
    .update({ role: role.data, branch_id: role.data === "customer" ? null : branchId })
    .eq("tenant_id", ctx.tenantId)
    .eq("profile_id", userId.data)
    .select("profile_id");
  if (error) done(formData, "/admin/users", "err", dbError(error.message, error.message));
  if (!updated?.length) done(formData, "/admin/users", "err", "Pengguna bukan member toko ini.");
  if (role.data !== "capster")
    await admin
      .from("capsters")
      .update({ profile_id: null })
      .eq("tenant_id", ctx.tenantId)
      .eq("profile_id", userId.data);
  revalidatePath("/admin/users");
  done(formData, "/admin/users", "ok", "Role diperbarui.");
}
