import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabasePublishableKey, supabaseUrl } from "@/lib/env";

let browserClient: SupabaseClient | undefined;

/** Klien Supabase untuk Client Component (realtime, RPC dari browser). Singleton per tab. */
export function getBrowserSupabase(): SupabaseClient {
  if (!browserClient) {
    browserClient = createBrowserClient(supabaseUrl(), supabasePublishableKey());
  }
  return browserClient;
}
