import type { Metadata } from "next";
import { Suspense } from "react";
import { LogOut } from "lucide-react";
import {
  cancelInvoiceAction,
  confirmInvoiceAction,
  extendTrialAction,
  savePlatformSettingsAction,
  setTenantPlanAction,
  setTenantSuspendedAction,
} from "@/app/actions/platform-admin";
import { platformSignOutAction } from "@/app/actions/platform";
import { requirePlatformAdmin } from "@/lib/platform-admin";
import { PLANS, isPlanId, subscriptionState, type SubscriptionPhase } from "@/lib/plans";
import { tenantUrl } from "@/lib/tenant-host";
import { rupiah } from "@/lib/format";
import { buttonClass } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { Card, Display, Eyebrow, FormAlert, Skeleton, StatTile } from "@/components/ui/misc";
import { SubmitButton } from "@/components/ui/submit-button";

export const metadata: Metadata = { title: "Panel platform", robots: { index: false } };
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const PHASE: Record<SubscriptionPhase, { label: string; cls: string }> = {
  trial: { label: "Trial", cls: "border-pole-blue/50 bg-pole-blue/15 text-pole-blue-hi" },
  active: { label: "Aktif", cls: "border-emerald-500/45 bg-emerald-500/15 text-emerald-400" },
  free: { label: "Gratis", cls: "border-white/40 bg-white/10 text-white" },
  grace: { label: "Masa tenggang", cls: "border-amber-500/45 bg-amber-500/15 text-amber-400" },
  expired: { label: "Habis", cls: "border-pole-red/50 bg-pole-red/15 text-pole-red-hi" },
  suspended: { label: "Nonaktif", cls: "border-pole-red/50 bg-pole-red/15 text-pole-red-hi" },
};

const fmt = (d: string | Date | null | undefined) =>
  d
    ? new Intl.DateTimeFormat("id-ID", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "Asia/Jakarta",
      }).format(new Date(d))
    : "—";

export default function PlatformAdminPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <section className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6">
      <Suspense fallback={<Skeleton className="h-[40rem]" />}>
        <Panel searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

async function Panel({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const me = await requirePlatformAdmin();
  const { admin } = me;
  const root = process.env.NEXT_PUBLIC_ROOT_DOMAIN ?? null;

  const [{ data: tenants }, { data: invoices }, { data: owners }, { data: settings }] = await Promise.all([
    admin
      .from("tenants")
      .select("id, slug, name, status, plan, trial_ends_at, paid_until, custom_domain, created_at")
      .order("created_at", { ascending: false }),
    admin
      .from("subscription_invoices")
      .select("id, number, tenant_id, plan, months, total, status, claimed_at, paid_at, created_at")
      .order("created_at", { ascending: false })
      .limit(50),
    admin.from("tenant_members").select("tenant_id, profile_id").eq("role", "admin").is("branch_id", null),
    admin.from("platform_settings").select("bank_name, bank_account, bank_holder, whatsapp").eq("id", 1).single(),
  ]);

  type Owner = { id: string; email: string; full_name: string; phone: string | null };
  const ownerIds = [...new Set((owners ?? []).map((o) => o.profile_id as string))];
  const { data: ownerProfiles } = ownerIds.length
    ? await admin.from("profiles").select("id, email, full_name, phone").in("id", ownerIds)
    : { data: [] as Owner[] };
  const profileById = new Map((ownerProfiles ?? []).map((p) => [p.id as string, p as Owner]));
  const ownerOf = new Map<string, Owner>();
  for (const o of owners ?? []) {
    const p = profileById.get(o.profile_id as string);
    if (p && !ownerOf.has(o.tenant_id as string)) ownerOf.set(o.tenant_id as string, p);
  }
  const nameOf = new Map((tenants ?? []).map((t) => [t.id as string, t.name as string]));
  const rows = (tenants ?? []).map((t) => ({ ...t, state: subscriptionState(t as never) }));
  const pending = (invoices ?? []).filter((i) => i.status === "pending");
  const paidThisMonth = (invoices ?? [])
    .filter(
      (i) => i.status === "paid" && i.paid_at && new Date(i.paid_at as string).getMonth() === new Date().getMonth(),
    )
    .reduce((s, i) => s + (i.total as number), 0);

  const ok = typeof sp.ok === "string" ? sp.ok : null;
  const err = typeof sp.err === "string" ? sp.err : null;

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Eyebrow className="text-pole-red-hi">Super admin</Eyebrow>
          <Display as="h1" className="mt-2 text-6xl text-white">
            Panel platform
          </Display>
          <p className="mt-2 text-sm text-zinc-500">Masuk sebagai {me.email}</p>
        </div>
        <form action={platformSignOutAction}>
          <button type="submit" className={buttonClass("ghost", "sm")}>
            <LogOut className="size-4" /> Keluar
          </button>
        </form>
      </div>

      {ok ? <FormAlert tone="success">{ok}</FormAlert> : null}
      {err ? <FormAlert tone="error">{err}</FormAlert> : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile label="Total toko" value={rows.length} />
        <StatTile label="Trial" value={rows.filter((r) => r.state.phase === "trial").length} />
        <StatTile label="Berbayar aktif" value={rows.filter((r) => r.state.phase === "active").length} />
        <StatTile label="Masuk bulan ini" value={rupiah(paidThisMonth)} />
      </div>

      <div>
        <h2 className="mb-4 font-display text-4xl uppercase text-white">Tagihan menunggu ({pending.length})</h2>
        {pending.length === 0 ? (
          <p className="text-sm text-zinc-500">Tidak ada tagihan yang menunggu konfirmasi.</p>
        ) : (
          <div className="space-y-3" data-testid="pending-invoices">
            {pending.map((i) => (
              <Card key={i.id as string} className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="font-semibold text-white">
                    {nameOf.get(i.tenant_id as string)} · {PLANS[isPlanId(i.plan) ? i.plan : "basic"].name} {i.months}{" "}
                    bulan
                  </p>
                  <p className="font-mono text-xs text-zinc-400">
                    {i.number} · dibuat {fmt(i.created_at as string)}
                    {i.claimed_at ? ` · klien bilang sudah transfer ${fmt(i.claimed_at as string)}` : ""}
                  </p>
                  <p className="mt-1 font-display text-3xl text-emerald-400">{rupiah(i.total as number)}</p>
                </div>
                <div className="flex gap-2">
                  <form action={cancelInvoiceAction}>
                    <input type="hidden" name="id" value={i.id as string} />
                    <SubmitButton variant="danger" size="sm">
                      Batalkan
                    </SubmitButton>
                  </form>
                  <form action={confirmInvoiceAction}>
                    <input type="hidden" name="id" value={i.id as string} />
                    <SubmitButton variant="success" size="sm" pendingLabel="Mengaktifkan…">
                      Dana masuk · aktifkan
                    </SubmitButton>
                  </form>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      <div>
        <h2 className="mb-4 font-display text-4xl uppercase text-white">Barbershop</h2>
        <div className="overflow-x-auto rounded-3xl border border-line">
          <table className="w-full min-w-[56rem] text-sm" data-testid="tenant-table">
            <thead className="bg-ink-2 text-left font-mono text-[11px] uppercase tracking-[0.15em] text-zinc-500">
              <tr>
                <th className="px-4 py-3">Toko</th>
                <th className="px-4 py-3">Pemilik</th>
                <th className="px-4 py-3">Paket</th>
                <th className="px-4 py-3">Berlaku s/d</th>
                <th className="px-4 py-3">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((t) => {
                const owner = ownerOf.get(t.id as string);
                const phase = PHASE[t.state.phase];
                return (
                  <tr key={t.id as string} data-tenant={t.slug as string} className="align-top">
                    <td className="px-4 py-3">
                      <a
                        href={tenantUrl(t.slug as string, root)}
                        className="font-semibold text-white underline-offset-4 hover:underline"
                        target="_blank"
                        rel="noreferrer"
                      >
                        {t.name as string}
                      </a>
                      <p className="font-mono text-xs text-zinc-500">
                        {t.slug as string}
                        {t.custom_domain ? ` · ${t.custom_domain as string}` : ""}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-zinc-300">
                      {owner ? (
                        <>
                          {owner.full_name}
                          <p className="font-mono text-xs text-zinc-500">
                            {owner.email}
                            {owner.phone ? ` · ${owner.phone}` : ""}
                          </p>
                        </>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full border px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.15em] ${phase.cls}`}
                      >
                        {phase.label}
                      </span>
                      <p className="mt-1 text-zinc-300">{PLANS[t.state.plan].name}</p>
                    </td>
                    <td className="px-4 py-3 text-zinc-300">
                      {t.state.endsAt ? fmt(t.state.endsAt) : "Tanpa batas"}
                      {t.state.daysLeft != null && t.state.phase !== "expired" ? (
                        <p className="text-xs text-zinc-500">{t.state.daysLeft} hari lagi</p>
                      ) : null}
                    </td>
                    <td className="space-y-2 px-4 py-3">
                      {t.status === "trial" ? (
                        <form action={extendTrialAction} className="flex items-center gap-2">
                          <input type="hidden" name="id" value={t.id as string} />
                          <Select name="days" defaultValue="7" className="w-28" aria-label="Tambah hari trial">
                            <option value="3">+3 hari</option>
                            <option value="7">+7 hari</option>
                            <option value="14">+14 hari</option>
                          </Select>
                          <SubmitButton variant="outline" size="sm">
                            Perpanjang trial
                          </SubmitButton>
                        </form>
                      ) : (
                        <form action={setTenantPlanAction} className="flex items-center gap-2">
                          <input type="hidden" name="id" value={t.id as string} />
                          <Select name="plan" defaultValue={t.plan as string} className="w-32" aria-label="Paket">
                            <option value="basic">Basic</option>
                            <option value="pro">Pro</option>
                            <option value="bisnis">Bisnis</option>
                          </Select>
                          <SubmitButton variant="outline" size="sm">
                            Ubah paket
                          </SubmitButton>
                        </form>
                      )}
                      <form action={setTenantSuspendedAction}>
                        <input type="hidden" name="id" value={t.id as string} />
                        <input type="hidden" name="suspend" value={t.status === "suspended" ? "0" : "1"} />
                        <SubmitButton variant={t.status === "suspended" ? "success" : "danger"} size="sm">
                          {t.status === "suspended" ? "Aktifkan" : "Nonaktifkan"}
                        </SubmitButton>
                      </form>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <Card className="max-w-3xl">
        <h2 className="font-display text-4xl uppercase text-white">Rekening & kontak</h2>
        <p className="mt-1 text-sm text-zinc-400">
          Tampil di halaman Langganan setiap owner untuk transfer pembayaran.
        </p>
        <form action={savePlatformSettingsAction} className="mt-5 grid gap-4 sm:grid-cols-2">
          <Field label="Bank" htmlFor="bank_name">
            <Input id="bank_name" name="bank_name" defaultValue={settings?.bank_name ?? ""} placeholder="BCA" />
          </Field>
          <Field label="No. rekening" htmlFor="bank_account">
            <Input id="bank_account" name="bank_account" defaultValue={settings?.bank_account ?? ""} />
          </Field>
          <Field label="Atas nama" htmlFor="bank_holder">
            <Input id="bank_holder" name="bank_holder" defaultValue={settings?.bank_holder ?? ""} />
          </Field>
          <Field label="WhatsApp konfirmasi" htmlFor="whatsapp" hint="mis. 62812xxxx">
            <Input id="whatsapp" name="whatsapp" defaultValue={settings?.whatsapp ?? ""} />
          </Field>
          <div className="sm:col-span-2">
            <SubmitButton>Simpan</SubmitButton>
          </div>
        </form>
      </Card>
    </div>
  );
}
