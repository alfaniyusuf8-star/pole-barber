import "server-only";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { supabasePublishableKey, supabaseUrl } from "@/lib/env";

/**
 * Klien Supabase per-request untuk Server Component / Server Action / Route Handler.
 * Membaca cookies() -> otomatis dinamis; panggil di dalam <Suspense> (Cache Components).
 */
export async function createClient() {
  const cookieStore = await cookies();
  // Supabase membaca jam (cek kedaluwarsa token) & melakukan I/O jaringan.
  // io(): keluarkan dari prerender (termasuk runtime prefetch per-sesi),
  // langsung resolve saat request / Server Action.
  await io();
  return createServerClient(supabaseUrl(), supabasePublishableKey(), {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Dipanggil dari Server Component (tidak boleh set cookie).
          // Aman diabaikan: proxy.ts yang me-refresh sesi di setiap request.
        }
      },
    },
  });
}
