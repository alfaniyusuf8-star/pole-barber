import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requestOrigin } from "@/lib/origin";
import { TENANT_ID_HEADER, TENANT_SLUG_HEADER, normalizeHost } from "@/lib/tenant-host";
import type { Tenant } from "@/lib/types";

export const TENANT_COLS =
  "id, slug, name, short_name, tagline, payment_instructions, status, trial_ends_at, paid_until, plan, custom_domain, settings, loyalty_stamps_enabled, loyalty_points_enabled, stamp_goal, stamp_reward_label, stamp_reward_percent, stamp_reward_max, stamp_expiry_days";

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

/**
 * Origin untuk link di email Auth (konfirmasi daftar). Redirect URL Supabase hanya
 * mengizinkan *.ROOT_DOMAIN, jadi pengunjung di domain sendiri toko diarahkan lewat
 * subdomain toko, lalu dikembalikan ke domain toko setelah konfirmasi.
 */
export async function authEmailOrigin(tenant: Pick<Tenant, "slug" | "custom_domain">) {
  const origin = await requestOrigin();
  const root = normalizeHost(process.env.NEXT_PUBLIC_ROOT_DOMAIN);
  if (!root) return { origin, returnToCustomDomain: false };
  const host = new URL(origin).hostname;
  const subdomain = `${tenant.slug}.${root}`;
  if (host === subdomain) return { origin, returnToCustomDomain: false };
  return { origin: `https://${subdomain}`, returnToCustomDomain: host === tenant.custom_domain };
}
