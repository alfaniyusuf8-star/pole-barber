import "server-only";
import type { Metadata } from "next";
import { getCurrentTenant } from "@/lib/tenant";

/** Judul & deskripsi halaman toko memakai nama toko (bukan merek platform). */
export async function tenantMetadata(section?: string): Promise<Metadata> {
  const tenant = await getCurrentTenant();
  const base = section ? `${section} · ${tenant.name}` : tenant.name;
  return {
    // absolute: judul toko tidak ikut template merek platform di root layout.
    title: {
      absolute: section ? base : `${tenant.name} — Booking barbershop online`,
      template: `%s · ${base}`,
    },
    description:
      tenant.tagline ||
      `Booking potong rambut online di ${tenant.name}: status capster & antrian live, lookbook, membership, dan home service.`,
    applicationName: tenant.name,
  };
}
