import "server-only";

// Integrasi Vercel REST API untuk "domain sendiri" milik toko.
// Domain client ditambahkan ke project Vercel yang sama (pola Vercel multi-tenant
// platforms): SSL otomatis, dan proxy.ts mengenali toko dari tenants.custom_domain.
//
// Env (server only):
//   PLATFORM_VERCEL_TOKEN       token Vercel (scope: team pemilik project)
//   PLATFORM_VERCEL_PROJECT_ID  id project, mis. prj_...
//   PLATFORM_VERCEL_TEAM_ID     id team, mis. team_...
//   VERCEL_API_URL              opsional (default https://api.vercel.com; untuk tes lokal)

export type DnsRecord = { type: "A" | "CNAME" | "TXT"; name: string; value: string; note?: string };

export type DomainStatus = {
  verified: boolean; // kepemilikan domain terverifikasi di Vercel
  misconfigured: boolean; // DNS belum mengarah ke Vercel
  records: DnsRecord[]; // record yang perlu dipasang client
  apex: boolean;
};

export class VercelApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
  ) {
    super(message);
  }
}

export function vercelDomainsEnabled(): boolean {
  return Boolean(
    process.env.PLATFORM_VERCEL_TOKEN && process.env.PLATFORM_VERCEL_PROJECT_ID && process.env.PLATFORM_VERCEL_TEAM_ID,
  );
}

async function api<T>(method: string, path: string, body?: unknown): Promise<T> {
  const base = (process.env.VERCEL_API_URL || "https://api.vercel.com").replace(/\/$/, "");
  const sep = path.includes("?") ? "&" : "?";
  const res = await fetch(
    `${base}${path}${sep}teamId=${encodeURIComponent(process.env.PLATFORM_VERCEL_TEAM_ID ?? "")}`,
    {
      method,
      headers: {
        authorization: `Bearer ${process.env.PLATFORM_VERCEL_TOKEN ?? ""}`,
        "content-type": "application/json",
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
    },
  );
  const text = await res.text();
  const json = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  if (!res.ok) {
    const err = (json.error ?? {}) as { message?: string; code?: string };
    throw new VercelApiError(err.message ?? `Vercel API ${res.status}`, res.status, err.code);
  }
  return json as T;
}

const project = () => encodeURIComponent(process.env.PLATFORM_VERCEL_PROJECT_ID ?? "");

type ProjectDomain = {
  name: string;
  apexName: string;
  verified: boolean;
  verification?: { type: string; domain: string; value: string; reason: string }[];
};

/** Tambah domain ke project. Domain apex otomatis ditemani www.domain (redirect ke apex). */
export async function addTenantDomain(domain: string): Promise<ProjectDomain> {
  let added: ProjectDomain;
  try {
    added = await api<ProjectDomain>("POST", `/v10/projects/${project()}/domains`, { name: domain });
  } catch (e) {
    // Sudah terpasang di project ini (mis. percobaan ulang) -> ambil datanya saja.
    if (
      e instanceof VercelApiError &&
      e.status === 409 &&
      /already.*this project|domain_already_in_use_by_project/i.test(`${e.message} ${e.code}`)
    ) {
      added = await api<ProjectDomain>("GET", `/v9/projects/${project()}/domains/${encodeURIComponent(domain)}`);
    } else {
      throw e;
    }
  }
  if (added.apexName === domain) {
    try {
      await api("POST", `/v10/projects/${project()}/domains`, {
        name: `www.${domain}`,
        redirect: domain,
        redirectStatusCode: 308,
      });
    } catch {
      // www opsional: kalau gagal (mis. sudah ada), domain utama tetap jalan.
    }
  }
  return added;
}

export async function removeTenantDomain(domain: string): Promise<void> {
  for (const name of [`www.${domain}`, domain]) {
    try {
      await api("DELETE", `/v9/projects/${project()}/domains/${encodeURIComponent(name)}`);
    } catch (e) {
      if (!(e instanceof VercelApiError && e.status === 404)) throw e;
    }
  }
}

type DomainConfig = {
  misconfigured: boolean;
  recommendedIPv4?: { rank: number; value: string[] }[];
  recommendedCNAME?: { rank: number; value: string }[];
};

/** Status + record DNS yang harus dipasang client. `verify` = minta Vercel cek ulang sekarang. */
export async function getTenantDomainStatus(domain: string, verify = false): Promise<DomainStatus> {
  let pd = await api<ProjectDomain>("GET", `/v9/projects/${project()}/domains/${encodeURIComponent(domain)}`);
  if (verify && !pd.verified) {
    try {
      pd = await api<ProjectDomain>("POST", `/v9/projects/${project()}/domains/${encodeURIComponent(domain)}/verify`);
    } catch {
      // belum bisa diverifikasi: tetap tampilkan instruksi
    }
  }
  const config = await api<DomainConfig>(
    "GET",
    `/v6/domains/${encodeURIComponent(domain)}/config?projectIdOrName=${project()}`,
  );
  const apex = pd.apexName === domain;
  const ipv4 = config.recommendedIPv4?.sort((a, b) => a.rank - b.rank)[0]?.value ?? ["76.76.21.21"];
  const cname = (config.recommendedCNAME?.sort((a, b) => a.rank - b.rank)[0]?.value ?? "cname.vercel-dns.com").replace(
    /\.$/,
    "",
  );
  const sub = apex ? "" : domain.slice(0, -(pd.apexName.length + 1));
  const records: DnsRecord[] = apex
    ? [
        ...ipv4.map((ip) => ({ type: "A" as const, name: "@", value: ip })),
        { type: "CNAME", name: "www", value: cname, note: "opsional, untuk www." + domain },
      ]
    : [{ type: "CNAME", name: sub, value: cname }];
  for (const v of pd.verification ?? []) {
    records.push({
      type: v.type === "TXT" ? "TXT" : (v.type as DnsRecord["type"]),
      name: v.domain === pd.apexName ? "@" : v.domain.slice(0, -(pd.apexName.length + 1)),
      value: v.value,
      note: "verifikasi kepemilikan",
    });
  }
  return { verified: pd.verified, misconfigured: config.misconfigured, records, apex };
}
