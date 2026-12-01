import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { currentTenantId } from "@/lib/tenant";
import type { Branch, Capster, CatalogItem, LookbookItem, MembershipTier, QueueCount } from "@/lib/types";

// Query katalog publik (RLS: anon boleh baca SEMUA toko -> setiap query WAJIB
// difilter tenant_id toko saat ini). Tidak di-cache supaya harga, status
// capster, dan antrian selalu segar; dipanggil di dalam <Suspense>.

const BRANCH_COLS =
  "id, slug, name, address, city, phone, maps_url, timezone, open_time, close_time, slot_minutes, home_service_enabled, home_service_fee, is_active, sort_order";
const CAPSTER_COLS =
  "id, branch_id, profile_id, slug, name, bio, specialties, photo_url, instagram, years_experience, status, status_updated_at, accepts_home_service, is_active, sort_order";

export const getBranches = cache(async (): Promise<Branch[]> => {
  const supabase = await createClient();
  const tenantId = await currentTenantId();
  const { data, error } = await supabase
    .from("branches")
    .select(BRANCH_COLS)
    .eq("tenant_id", tenantId)
    .eq("is_active", true)
    .order("sort_order");
  if (error) throw new Error(`Gagal memuat cabang: ${error.message}`);
  return (data ?? []) as Branch[];
});

export const getCatalog = cache(async (): Promise<CatalogItem[]> => {
  const supabase = await createClient();
  const tenantId = await currentTenantId();
  const { data, error } = await supabase
    .from("branch_service_catalog")
    .select("*")
    .eq("tenant_id", tenantId)
    .order("sort_order");
  if (error) throw new Error(`Gagal memuat layanan: ${error.message}`);
  return (data ?? []) as CatalogItem[];
});

export const getCapsters = cache(async (): Promise<Capster[]> => {
  const supabase = await createClient();
  const tenantId = await currentTenantId();
  const { data, error } = await supabase
    .from("capsters")
    .select(CAPSTER_COLS)
    .eq("tenant_id", tenantId)
    .eq("is_active", true)
    .order("sort_order");
  if (error) throw new Error(`Gagal memuat capster: ${error.message}`);
  return (data ?? []) as Capster[];
});

export async function getCapsterBySlug(slug: string): Promise<Capster | null> {
  const supabase = await createClient();
  const tenantId = await currentTenantId();
  const { data } = await supabase
    .from("capsters")
    .select(CAPSTER_COLS)
    .eq("tenant_id", tenantId)
    .eq("slug", slug)
    .eq("is_active", true)
    .maybeSingle();
  return (data as Capster | null) ?? null;
}

export const getTiers = cache(async (): Promise<MembershipTier[]> => {
  const supabase = await createClient();
  const tenantId = await currentTenantId();
  const { data, error } = await supabase
    .from("membership_tiers")
    .select("*")
    .eq("tenant_id", tenantId)
    .eq("is_active", true)
    .order("sort_order");
  if (error) throw new Error(`Gagal memuat tier: ${error.message}`);
  return (data ?? []).map((t) => ({ ...t, point_multiplier: Number(t.point_multiplier) })) as MembershipTier[];
});

export type LookbookEntry = LookbookItem & {
  capster: { name: string; slug: string } | null;
  branch: { name: string; slug: string } | null;
};

export async function getLookbook(opts: { category?: string; capsterId?: string; limit?: number } = {}) {
  const supabase = await createClient();
  const tenantId = await currentTenantId();
  let query = supabase
    .from("lookbook_items")
    .select("*, capster:capsters(name, slug), branch:branches(name, slug)")
    .eq("tenant_id", tenantId)
    .eq("is_published", true)
    .order("is_featured", { ascending: false })
    .order("sort_order");
  if (opts.category) query = query.eq("category", opts.category);
  if (opts.capsterId) query = query.eq("capster_id", opts.capsterId);
  if (opts.limit) query = query.limit(opts.limit);
  const { data, error } = await query;
  if (error) throw new Error(`Gagal memuat lookbook: ${error.message}`);
  return (data ?? []) as LookbookEntry[];
}

export async function getLookbookCategories(): Promise<string[]> {
  const supabase = await createClient();
  const tenantId = await currentTenantId();
  const { data } = await supabase
    .from("lookbook_items")
    .select("category")
    .eq("tenant_id", tenantId)
    .eq("is_published", true);
  return Array.from(new Set((data ?? []).map((r) => r.category as string))).sort();
}

export const getQueueCounts = cache(async (): Promise<QueueCount[]> => {
  const supabase = await createClient();
  const tenantId = await currentTenantId();
  const { data, error } = await supabase.rpc("get_branch_queue_count", { p_tenant_id: tenantId });
  if (error) throw new Error(`Gagal memuat antrian: ${error.message}`);
  return (data ?? []) as QueueCount[];
});
