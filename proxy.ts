import type { NextRequest } from "next/server";
import { handleRequest } from "@/lib/supabase/proxy";

// Next.js 16: "middleware" diganti "proxy" (runtime Node.js).
// 1) Tentukan toko dari host (subdomain) -> header x-pb-tenant-*.
// 2) Host platform (domain utama) -> rewrite ke /platform/*.
// 3) Refresh sesi Supabase + proteksi rute yang butuh login.
export async function proxy(request: NextRequest) {
  return handleRequest(request);
}

export const config = {
  matcher: [
    // Semua path kecuali aset statis & gambar.
    "/((?!_next/static|_next/image|favicon.ico|icon.svg|fonts/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico|woff2?)$).*)",
  ],
};
