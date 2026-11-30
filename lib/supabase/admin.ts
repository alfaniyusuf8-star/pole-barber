import "server-only";
import { createClient } from "@supabase/supabase-js";
import { supabaseUrl } from "@/lib/env";

/**
 * Klien service-role (bypass RLS). HANYA untuk halaman/aksi admin, dan HANYA
 * setelah requireAdmin() lolos. Jangan pernah diimpor dari Client Component.
 */
export function createAdminClient() {
  const key = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) {
    throw new Error(
      "SUPABASE_SECRET_KEY (atau SUPABASE_SERVICE_ROLE_KEY) belum di-set. Dibutuhkan untuk halaman admin.",
    );
  }
  return createClient(supabaseUrl(), key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
