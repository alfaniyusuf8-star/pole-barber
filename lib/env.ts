// Akses env terpusat. NEXT_PUBLIC_* harus ditulis literal supaya di-inline saat build.
// Mendukung key format baru Supabase (publishable/secret) maupun lama (anon/service_role).

export function supabaseUrl(): string {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL belum di-set. Isi di .env.local / Vercel Environment Variables.");
  }
  return url;
}

export function supabasePublishableKey(): string {
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!key) {
    throw new Error("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (atau NEXT_PUBLIC_SUPABASE_ANON_KEY) belum di-set.");
  }
  return key;
}
