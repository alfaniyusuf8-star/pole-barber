import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Default Next.js 16.4: Cache Components + Partial Prefetching.
  // Konsekuensinya: semua akses data dinamis (cookies, searchParams, query
  // Supabase) dibungkus <Suspense> supaya static shell tetap terkirim instan.
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
        ],
      },
    ];
  },
};

export default nextConfig;
