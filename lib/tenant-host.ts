// Resolusi "host -> toko" (murni, tanpa I/O) supaya mudah diuji.
//
//  domainkamu.com / www.domainkamu.com   -> situs platform (pendaftaran client, panel platform)
//  kings.domainkamu.com                  -> toko "kings"
//  kings.localhost:3000                  -> toko "kings" (development)
//  host lain (mis. *.vercel.app)         -> mode pratinjau: toko dari ?toko=slug / cookie,
//                                           fallback DEFAULT_TENANT_SLUG

export const TENANT_ID_HEADER = "x-pb-tenant-id";
export const TENANT_SLUG_HEADER = "x-pb-tenant-slug";
export const PREVIEW_COOKIE = "pb_toko";
export const PREVIEW_QUERY = "toko";

const SLUG_RE = /^[a-z0-9][a-z0-9-]{1,30}[a-z0-9]$/;

export type HostTarget =
  { kind: "platform" } | { kind: "tenant"; slug: string; via: "subdomain" | "preview" } | { kind: "invalid" };

export function normalizeHost(raw: string | null | undefined): string {
  return (raw ?? "").split(",")[0]!.trim().toLowerCase().replace(/:\d+$/, "").replace(/\.$/, "");
}

export function isValidSlug(slug: string): boolean {
  return SLUG_RE.test(slug) && !slug.includes("--");
}

export function resolveHost(opts: {
  host: string;
  rootDomain?: string | null;
  previewSlug?: string | null;
  defaultSlug?: string | null;
}): HostTarget {
  const host = normalizeHost(opts.host);
  const root = normalizeHost(opts.rootDomain);

  const sub = (suffix: string): HostTarget => {
    const label = host.slice(0, -(suffix.length + 1));
    if (label === "www") return { kind: "platform" };
    // Hanya satu level subdomain: a.b.domain.com tidak valid.
    if (!label || label.includes(".") || !isValidSlug(label)) return { kind: "invalid" };
    return { kind: "tenant", slug: label, via: "subdomain" };
  };

  if (root) {
    if (host === root) return { kind: "platform" };
    if (host.endsWith(`.${root}`)) return sub(root);
  }
  if (host.endsWith(".localhost")) return sub("localhost");

  // Pratinjau (vercel.app, localhost tanpa subdomain, IP): pilih toko lewat query/cookie.
  const preview = (opts.previewSlug ?? "").toLowerCase();
  if (preview && isValidSlug(preview)) return { kind: "tenant", slug: preview, via: "preview" };
  const fallback = (opts.defaultSlug ?? "").toLowerCase();
  if (fallback && isValidSlug(fallback)) return { kind: "tenant", slug: fallback, via: "preview" };
  return { kind: "platform" };
}

/** Alamat publik toko (dipakai panel platform & email). */
export function tenantUrl(slug: string, rootDomain?: string | null, path = "/"): string {
  const root = normalizeHost(rootDomain);
  if (root) return `https://${slug}.${root}${path}`;
  return `${path}${path.includes("?") ? "&" : "?"}${PREVIEW_QUERY}=${slug}`;
}
