import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { TENANT_ID_HEADER, TENANT_SLUG_HEADER } from "@/lib/tenant-host";
import type { Tenant } from "@/lib/types";

export const TENANT_COLS =
  "id, slug, name, short_name, tagline, payment_instructions, status, trial_ends_at, plan, custom_domain, settings";

/**
 * Toko untuk request ini. Sumbernya header yang HANYA diisi proxy.ts dari host
 * (subdomain) — tidak pernah dari input form / query, jadi aman dipakai untuk
 * otorisasi di Server Action. Runtime API: panggil di dalam <Suspense>.
 */
export const getCurrentTenant = cache(async (): Promise<Tenant> => {
  const h = await headers();
  const id = h.get(TENANT_ID_HEADER);
  const slug = h.get(TENANT_SLUG_HEADER);
  if (!id || !slug) notFound();
  const supabase = await createClient();
  const { data, error } = await supabase.from("tenants").select(TENANT_COLS).eq("id", id).maybeSingle();
  if (error) throw new Error(`Gagal memuat toko: ${error.message}`);
  if (!data) notFound();
  return { ...data, payment_instructions: data.payment_instructions ?? [] } as Tenant;
});

/** id toko saat ini tanpa query DB (untuk filter cepat). */
export async function currentTenantId(): Promise<string> {
  const h = await headers();
  const id = h.get(TENANT_ID_HEADER);
  if (!id) notFound();
  return id;
}
