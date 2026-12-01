"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { parseSite } from "@/lib/site";
import { SITE_PREVIEW_COOKIE } from "@/lib/site-server";

const PAGE = "/admin/tampilan";
export type SiteEditorState = { ok?: string; error?: string; savedAt?: number } | null;

async function requireOwner() {
  const ctx = await requireAdmin(PAGE);
  if (!ctx.isSuper) return null;
  return ctx;
}

/** Simpan draft; intent "preview" -> buka situs dalam mode pratinjau, "publish" -> langsung tayang. */
export async function siteEditorAction(_prev: SiteEditorState, formData: FormData): Promise<SiteEditorState> {
  const ctx = await requireOwner();
  if (!ctx) return { error: "Hanya owner toko yang bisa mengubah tampilan website." };
  let raw: unknown;
  try {
    raw = JSON.parse(String(formData.get("data") ?? "{}"));
  } catch {
    return { error: "Data tidak valid." };
  }
  const site = parseSite(raw);
  const intent = String(formData.get("intent") ?? "save");
  const admin = createAdminClient();
  const now = new Date().toISOString();
  const row: Record<string, unknown> =
    intent === "publish"
      ? { tenant_id: ctx.tenantId, draft: site, published: site, published_at: now }
      : { tenant_id: ctx.tenantId, draft: site };
  const { error } = await admin.from("site_settings").upsert(row, { onConflict: "tenant_id" });
  if (error) return { error: error.message };

  if (intent === "preview") {
    (await cookies()).set(SITE_PREVIEW_COOKIE, ctx.tenantId, {
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      maxAge: 60 * 60 * 2,
    });
    redirect("/");
  }
  if (intent === "publish") {
    revalidatePath("/", "layout");
    return { ok: "Tampilan baru sudah tayang untuk pelanggan.", savedAt: Date.now() };
  }
  return { ok: "Draft tersimpan.", savedAt: Date.now() };
}

/** Dari bilah pratinjau: terbitkan draft apa adanya. */
export async function publishSiteAction() {
  const ctx = await requireOwner();
  if (!ctx) redirect("/");
  const admin = createAdminClient();
  const { data } = await admin.from("site_settings").select("draft").eq("tenant_id", ctx.tenantId).maybeSingle();
  const site = parseSite(data?.draft);
  await admin
    .from("site_settings")
    .upsert(
      { tenant_id: ctx.tenantId, draft: site, published: site, published_at: new Date().toISOString() },
      { onConflict: "tenant_id" },
    );
  (await cookies()).delete(SITE_PREVIEW_COOKIE);
  revalidatePath("/", "layout");
  redirect("/?terbit=1");
}

export async function exitSitePreviewAction() {
  (await cookies()).delete(SITE_PREVIEW_COOKIE);
  redirect(PAGE);
}

/** Buang perubahan draft: kembali ke versi yang sedang tayang. */
export async function discardSiteDraftAction() {
  const ctx = await requireOwner();
  if (!ctx) redirect(PAGE);
  const admin = createAdminClient();
  const { data } = await admin.from("site_settings").select("published").eq("tenant_id", ctx.tenantId).maybeSingle();
  if (data) await admin.from("site_settings").update({ draft: data.published }).eq("tenant_id", ctx.tenantId);
  redirect(`${PAGE}?ok=${encodeURIComponent("Draft dikembalikan ke versi yang tayang.")}`);
}
