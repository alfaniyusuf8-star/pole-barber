import type { Metadata } from "next";
import { Suspense } from "react";
import { CheckCircle2, Globe, Hourglass } from "lucide-react";
import { getAdminScope, type SP } from "@/lib/admin";
import { tenantUrl } from "@/lib/tenant-host";
import Link from "next/link";
import { PLANS, subscriptionState } from "@/lib/plans";
import { getTenantDomainStatus, vercelDomainsEnabled, type DomainStatus } from "@/lib/vercel-domains";
import { checkCustomDomain, connectCustomDomain, removeCustomDomain } from "@/app/actions/domain";
import { AdminFlash, AdminHeader } from "@/components/admin/ui";
import { Badge } from "@/components/ui/badge";
import { CopyButton } from "@/components/ui/copy-button";
import { Field, Input } from "@/components/ui/field";
import { Card, FormAlert, Skeleton } from "@/components/ui/misc";
import { SubmitButton } from "@/components/ui/submit-button";

export const metadata: Metadata = { title: "Domain" };
type SearchParams = Promise<SP>;

export default function AdminDomainPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<Skeleton className="h-[30rem]" />}>
      <DomainView searchParams={searchParams} />
    </Suspense>
  );
}

async function DomainView({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const scope = await getAdminScope(sp);
  const { data: tenant } = await scope.admin
    .from("tenants")
    .select("slug, custom_domain, custom_domain_verified_at, status, plan, trial_ends_at, paid_until")
    .eq("id", scope.tenantId)
    .single();
  const root = process.env.NEXT_PUBLIC_ROOT_DOMAIN;
  const builtIn = tenantUrl(tenant!.slug as string, root);
  const domain = (tenant?.custom_domain as string | null) ?? null;
  const enabled = vercelDomainsEnabled();
  const planAllows = PLANS[subscriptionState(tenant!).plan].customDomain;

  let status: DomainStatus | null = null;
  let statusError: string | null = null;
  if (domain && enabled) {
    try {
      status = await getTenantDomainStatus(domain);
    } catch {
      statusError = "Status DNS belum bisa diambil dari Vercel. Coba muat ulang halaman.";
    }
  }
  const active =
    Boolean(tenant?.custom_domain_verified_at) || (status ? status.verified && !status.misconfigured : false);

  return (
    <div className="max-w-4xl">
      <AdminHeader eyebrow="Website" title="Domain" />
      <AdminFlash sp={sp} />

      <Card className="mb-6">
        <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-zinc-500">Alamat bawaan (selalu aktif)</p>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <a href={builtIn} className="font-mono text-lg text-pole-blue-hi underline-offset-4 hover:underline">
            {builtIn.replace(/^https?:\/\//, "")}
          </a>
          <CopyButton text={builtIn} label="Salin" />
        </div>
      </Card>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Globe className="size-6 text-pole-blue-hi" />
            <p className="font-display text-4xl uppercase leading-none text-white">Domain sendiri</p>
          </div>
          {domain ? (
            active ? (
              <Badge tone="green" glow dot>
                <CheckCircle2 className="size-3" /> Aktif
              </Badge>
            ) : (
              <Badge tone="amber" dot pulse>
                <Hourglass className="size-3" /> Menunggu DNS
              </Badge>
            )
          ) : null}
        </div>

        {!enabled ? (
          <div className="mt-5">
            <FormAlert tone="info">
              Fitur domain sendiri belum diaktifkan oleh pengelola platform. Sementara itu website kamu tetap bisa
              dibuka lewat alamat bawaan di atas.
            </FormAlert>
          </div>
        ) : !planAllows && !domain ? (
          <div className="mt-5">
            <FormAlert tone="info">
              Domain sendiri tersedia mulai paket Pro.{" "}
              <Link href="/admin/billing" className="font-semibold underline underline-offset-4">
                Lihat paket
              </Link>
            </FormAlert>
          </div>
        ) : !scope.isSuper ? (
          <p className="mt-4 text-sm text-zinc-400">Hanya owner toko yang bisa mengatur domain.</p>
        ) : !domain ? (
          <form action={connectCustomDomain} className="mt-5 space-y-4">
            <p className="text-sm text-zinc-400">
              Punya domain sendiri (mis. <b className="text-zinc-200">kingsbarber.com</b> atau{" "}
              <b className="text-zinc-200">booking.kingsbarber.com</b>)? Pasang di sini supaya pelanggan membuka website
              booking lewat domain kamu. SSL (https) dibuat otomatis.
            </p>
            <Field label="Nama domain" htmlFor="domain">
              <Input id="domain" name="domain" required placeholder="kingsbarber.com" autoComplete="off" />
            </Field>
            <SubmitButton pendingLabel="Memasang…">Pasang domain</SubmitButton>
          </form>
        ) : (
          <div className="mt-5 space-y-5">
            <p className="font-mono text-2xl text-white">{domain}</p>
            {statusError ? <FormAlert tone="error">{statusError}</FormAlert> : null}
            {active ? (
              <FormAlert tone="success">
                Website toko bisa dibuka di{" "}
                <a href={`https://${domain}`} className="underline">
                  https://{domain}
                </a>
                .
              </FormAlert>
            ) : status ? (
              <div className="space-y-3">
                <p className="text-sm text-zinc-300">
                  Buka panel tempat kamu membeli domain (Domainesia, Niagahoster, Rumahweb, Cloudflare, dll.), menu{" "}
                  <b>DNS / Zone Editor</b>, lalu tambahkan record berikut. Hapus record A/CNAME lama dengan nama yang
                  sama kalau ada.
                </p>
                <div className="overflow-x-auto rounded-2xl border border-line">
                  <table className="w-full text-left text-sm" data-testid="dns-records">
                    <thead className="bg-ink-3 font-mono text-[11px] uppercase tracking-[0.16em] text-zinc-500">
                      <tr>
                        <th className="px-4 py-2">Tipe</th>
                        <th className="px-4 py-2">Nama / Host</th>
                        <th className="px-4 py-2">Nilai / Target</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line font-mono">
                      {status.records.map((r) => (
                        <tr key={`${r.type}-${r.name}-${r.value}`}>
                          <td className="px-4 py-3 text-white">{r.type}</td>
                          <td className="px-4 py-3 text-white">{r.name}</td>
                          <td className="px-4 py-3">
                            <span className="break-all text-pole-blue-hi">{r.value}</span>
                            {r.note ? <span className="block text-xs text-zinc-500">{r.note}</span> : null}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="text-xs text-zinc-500">
                  Perubahan DNS biasanya aktif dalam beberapa menit, kadang sampai 24 jam. Setelah dipasang, klik “Cek
                  ulang”.
                </p>
              </div>
            ) : null}
            <div className="flex flex-wrap gap-3">
              {!active ? (
                <form action={checkCustomDomain}>
                  <SubmitButton variant="blue" pendingLabel="Mengecek…">
                    Cek ulang
                  </SubmitButton>
                </form>
              ) : null}
              <form action={removeCustomDomain}>
                <SubmitButton variant="danger" pendingLabel="Melepas…">
                  Lepas domain
                </SubmitButton>
              </form>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
