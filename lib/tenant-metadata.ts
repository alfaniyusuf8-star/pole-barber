import "server-only";
import type { Metadata } from "next";
import { getCurrentTenant } from "@/lib/tenant";
import { getSite } from "@/lib/site-server";

/** Judul & deskripsi halaman toko memakai nama toko (bukan merek platform). */
export async function tenantMetadata(section?: string): Promise<Metadata> {
  const [tenant, { site }] = await Promise.all([getCurrentTenant(), getSite()]);
  const base = section ? `${section} · ${tenant.name}` : tenant.name;
  const seoDescription = site.seo.description || undefined;
  return {
    // absolute: judul toko tidak ikut template merek platform di root layout.
    title: {
      absolute: section ? base : site.seo.title || `${tenant.name} — Booking barbershop online`,
      template: `%s · ${base}`,
    },
    description:
      seoDescription ||
      tenant.tagline ||
      `Booking potong rambut online di ${tenant.name}: status capster & antrian live, lookbook, membership, dan home service.`,
    applicationName: tenant.name,
    openGraph: {
      title: site.seo.title || tenant.name,
      description: seoDescription || tenant.tagline || undefined,
      siteName: tenant.name,
      ...(site.seo.image_url ? { images: [{ url: site.seo.image_url }] } : {}),
    },
  };
}
