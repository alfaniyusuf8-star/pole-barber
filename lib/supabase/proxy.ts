import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { supabasePublishableKey, supabaseUrl } from "@/lib/env";
import {
  PREVIEW_COOKIE,
  PREVIEW_QUERY,
  TENANT_ID_HEADER,
  TENANT_SLUG_HEADER,
  resolveHost,
} from "@/lib/tenant-host";
import { isBlocked, subscriptionState } from "@/lib/plans";

/** Rute toko yang wajib login (cek optimistis; otorisasi role tetap di server). */
const PROTECTED: RegExp[] = [
  /^\/account(\/|$)/,
  /^\/admin(\/|$)/,
  /^\/capster(\/|$)/,
  /^\/checkin(\/|$)/,
  /^\/booking\/[^/]+/,
];

/** Saat toko nonaktif (suspend / langganan habis), hanya admin yang masih bisa masuk (untuk membayar). */
const SUSPENDED_ALLOWED: RegExp[] = [/^\/admin(\/|$)/, /^\/login$/, /^\/auth\//];

const NOT_FOUND_PATH = "/platform/toko-tidak-ditemukan";
const SUSPENDED_PATH = "/platform/toko-nonaktif";

type TenantRow = {
  id: string;
  slug: string;
  status: "trial" | "active" | "suspended";
  plan: string;
  trial_ends_at: string | null;
  paid_until: string | null;
};

// Cache kecil per instance server: proxy berjalan di setiap request.
const tenantCache = new Map<string, { at: number; value: TenantRow | null }>();
const TENANT_TTL_MS = 30_000;

/** Cari toko berdasarkan slug (subdomain) atau domain sendiri. */
async function lookupTenant(by: "slug" | "custom_domain", value: string): Promise<TenantRow | null | "error"> {
  const key = `${by}:${value}`;
  const hit = tenantCache.get(key);
  if (hit && Date.now() - hit.at < TENANT_TTL_MS) return hit.value;
  try {
    const res = await fetch(
      `${supabaseUrl()}/rest/v1/tenants?${by}=eq.${encodeURIComponent(value)}&select=id,slug,status,plan,trial_ends_at,paid_until&limit=1`,
      { headers: { apikey: supabasePublishableKey(), accept: "application/json" }, cache: "no-store" },
    );
    if (!res.ok) return "error";
    const rows = (await res.json()) as TenantRow[];
    const row = rows[0] ?? null;
    tenantCache.set(key, { at: Date.now(), value: row });
    if (tenantCache.size > 500) tenantCache.delete(tenantCache.keys().next().value!);
    return row;
  } catch {
    return "error";
  }
}

function hasAuthCookie(request: NextRequest) {
  return request.cookies.getAll().some((c) => c.name.startsWith("sb-") && c.name.includes("-auth-token"));
}

export async function handleRequest(request: NextRequest) {
  const url = request.nextUrl;
  const path = url.pathname;
  const previewParam = url.searchParams.get(PREVIEW_QUERY);

  // x-forwarded-host dulu: render internal Next (mis. redirect setelah Server Action)
  // memanggil server lewat origin internal, host asli hanya ada di header ini.
  // Memalsukan host tidak memberi hak apa pun: otorisasi tetap per keanggotaan toko di DB.
  const target = resolveHost({
    host: request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? url.host,
    rootDomain: process.env.NEXT_PUBLIC_ROOT_DOMAIN,
    previewSlug: previewParam ?? request.cookies.get(PREVIEW_COOKIE)?.value,
    defaultSlug: process.env.DEFAULT_TENANT_SLUG,
  });

  // Header toko HANYA boleh diisi proxy (header kiriman browser dibuang).
  const headers = new Headers(request.headers);
  headers.delete(TENANT_ID_HEADER);
  headers.delete(TENANT_SLUG_HEADER);

  let rewrite: URL | null = null;
  let isTenant = false;
  let setPreviewCookie: string | null = null;

  if (target.kind === "invalid") {
    rewrite = new URL(NOT_FOUND_PATH, url);
  } else if (target.kind === "platform") {
    rewrite = new URL(path.startsWith("/platform") ? path : `/platform${path === "/" ? "" : path}`, url);
    rewrite.search = url.search;
  } else {
    if (path.startsWith("/platform")) {
      rewrite = new URL("/_tidak-ada", url); // halaman platform tidak tersedia di situs toko
    } else {
      const tenant =
        target.kind === "custom"
          ? await lookupTenant("custom_domain", target.domain)
          : await lookupTenant("slug", target.slug);
      if (tenant === "error") {
        return new NextResponse("Layanan sedang sibuk, coba muat ulang sebentar lagi.", {
          status: 503,
          headers: { "content-type": "text/plain; charset=utf-8", "retry-after": "5" },
        });
      }
      if (!tenant) {
        rewrite = new URL(NOT_FOUND_PATH, url);
      } else {
        headers.set(TENANT_ID_HEADER, tenant.id);
        headers.set(TENANT_SLUG_HEADER, tenant.slug);
        isTenant = true;
        if (isBlocked(subscriptionState(tenant)) && !SUSPENDED_ALLOWED.some((re) => re.test(path))) {
          rewrite = new URL(SUSPENDED_PATH, url);
        }
        if (
          target.kind === "tenant" &&
          target.via === "preview" &&
          previewParam &&
          previewParam.toLowerCase() === tenant.slug
        ) {
          setPreviewCookie = tenant.slug;
        }
      }
    }
  }

  const isProtected = isTenant && !rewrite && PROTECTED.some((re) => re.test(path));

  const build = () => {
    const res = rewrite
      ? NextResponse.rewrite(rewrite, { request: { headers } })
      : NextResponse.next({ request: { headers } });
    if (setPreviewCookie) {
      res.cookies.set(PREVIEW_COOKIE, setPreviewCookie, {
        path: "/",
        sameSite: "lax",
        maxAge: 60 * 60 * 24 * 30,
      });
    }
    return res;
  };

  // Pengunjung anonim tanpa cookie sesi: tidak perlu menyentuh Auth sama sekali.
  if (!hasAuthCookie(request)) {
    return isProtected ? redirectToLogin(request) : build();
  }

  let response = build();
  const supabase = createServerClient(supabaseUrl(), supabasePublishableKey(), {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, extraHeaders) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        headers.set("cookie", request.headers.get("cookie") ?? "");
        response = build();
        for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options);
        for (const [key, value] of Object.entries(extraHeaders ?? {})) response.headers.set(key, value);
      },
    },
  });

  // Jangan taruh logika apa pun di antara createServerClient dan getClaims():
  // inilah yang me-refresh token & menulis cookie baru.
  const { data } = await supabase.auth.getClaims();
  const isLoggedIn = Boolean(data?.claims?.sub);

  if (!isLoggedIn && isProtected) {
    const redirect = redirectToLogin(request);
    for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
    return redirect;
  }
  return response;
}

/** Origin yang dilihat browser (host asli, bukan host internal server). */
function publicOrigin(request: NextRequest) {
  const host = (request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? request.nextUrl.host)
    .split(",")[0]!
    .trim();
  const proto =
    request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() ??
    (/^(localhost|127\.|[^:]+\.localhost)/.test(host) ? "http" : request.nextUrl.protocol.replace(":", ""));
  return `${proto}://${host}`;
}

function redirectToLogin(request: NextRequest) {
  const url = new URL("/login", publicOrigin(request));
  url.searchParams.set("next", request.nextUrl.pathname + request.nextUrl.search);
  return NextResponse.redirect(url);
}
