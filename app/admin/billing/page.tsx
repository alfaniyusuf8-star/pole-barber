import type { Metadata } from "next";
import { Suspense } from "react";
import { Check, MessageCircle } from "lucide-react";
import { getAdminScope, type SP } from "@/lib/admin";
import { cancelInvoiceAction, claimInvoiceAction, createInvoiceAction } from "@/app/actions/billing";
import { BILLING_PERIODS, PLANS, PLAN_LIST, isPlanId, planFeatures, subscriptionState } from "@/lib/plans";
import { rupiah } from "@/lib/format";
import { AdminFlash, AdminHeader } from "@/components/admin/ui";
import { Card, FormAlert, Skeleton } from "@/components/ui/misc";
import { Field, Select } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { buttonClass } from "@/components/ui/button";

export const metadata: Metadata = { title: "Langganan" };
type SearchParams = Promise<SP>;

const fmt = (d: string | Date | null | undefined) =>
  d
    ? new Intl.DateTimeFormat("id-ID", {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "Asia/Jakarta",
      }).format(new Date(d))
    : "—";

export default function BillingPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<Skeleton className="h-[36rem]" />}>
      <BillingView searchParams={searchParams} />
    </Suspense>
  );
}

async function BillingView({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const scope = await getAdminScope(sp);
  const { admin, tenantId } = scope;
  const [{ data: t }, { data: invoices }, { data: settings }, { count: branchCount }, { count: capsterCount }] =
    await Promise.all([
      admin.from("tenants").select("name, status, plan, trial_ends_at, paid_until").eq("id", tenantId).single(),
      admin
        .from("subscription_invoices")
        .select(
          "id, number, plan, months, amount, unique_code, total, status, claimed_at, paid_at, period_end, created_at",
        )
        .eq("tenant_id", tenantId)
        .order("created_at", { ascending: false })
        .limit(20),
      admin.from("platform_settings").select("bank_name, bank_account, bank_holder, whatsapp").eq("id", 1).single(),
      admin.from("branches").select("id", { count: "exact", head: true }).eq("tenant_id", tenantId),
      admin
        .from("capsters")
        .select("id", { count: "exact", head: true })
        .eq("tenant_id", tenantId)
        .eq("is_active", true),
    ]);
  const state = subscriptionState(t!);
  const plan = PLANS[state.plan];
  const pending = (invoices ?? []).find((i) => i.status === "pending") ?? null;
  const history = (invoices ?? []).filter((i) => i.status !== "pending");
  const owner = scope.isSuper;

  const phaseText: Record<string, string> = {
    trial: `Trial gratis (fitur ${PLANS.pro.name}) sampai ${fmt(state.endsAt)} · ${state.daysLeft} hari lagi`,
    active: `Aktif sampai ${fmt(state.endsAt)} · ${state.daysLeft} hari lagi`,
    free: "Aktif tanpa batas waktu",
    grace: `Masa aktif habis ${fmt(state.endsAt)}. Website dinonaktifkan dalam ${state.daysLeft} hari.`,
    expired: `Habis sejak ${fmt(state.endsAt)}. Website booking nonaktif sampai pembayaran dikonfirmasi.`,
    suspended: "Dinonaktifkan oleh pengelola platform.",
  };

  const wa = settings?.whatsapp?.replace(/\D/g, "").replace(/^0/, "62");
  const waText = pending
    ? encodeURIComponent(
        `Halo, saya sudah transfer langganan ${t?.name} (${pending.number}) sebesar ${rupiah(pending.total as number)}.`,
      )
    : "";

  return (
    <div className="max-w-5xl">
      <AdminHeader eyebrow="Akun toko" title="Langganan" />
      <AdminFlash sp={sp} />

      <Card className="mb-8 flex flex-wrap items-center justify-between gap-6" data-testid="current-plan">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-zinc-500">Paket sekarang</p>
          <p className="mt-1 font-display text-5xl uppercase text-white">{plan.name}</p>
          <p className="mt-1 text-sm text-zinc-400">{phaseText[state.phase]}</p>
        </div>
        <div className="grid grid-cols-2 gap-6 text-sm">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-zinc-500">Cabang</p>
            <p className="font-display text-3xl text-white">
              {branchCount ?? 0}
              <span className="text-lg text-zinc-500">/{plan.maxBranches ?? "∞"}</span>
            </p>
          </div>
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-zinc-500">Capster aktif</p>
            <p className="font-display text-3xl text-white">
              {capsterCount ?? 0}
              <span className="text-lg text-zinc-500">/{plan.maxCapsters ?? "∞"}</span>
            </p>
          </div>
        </div>
      </Card>

      {!owner ? (
        <p className="text-sm text-zinc-400">Hanya owner toko yang bisa mengurus pembayaran langganan.</p>
      ) : null}

      {owner && pending ? (
        <Card className="mb-8 space-y-5 border-emerald-500/40" data-testid="pending-invoice">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-emerald-400">Menunggu pembayaran</p>
              <p className="mt-1 text-white">
                {PLANS[isPlanId(pending.plan) ? pending.plan : "basic"].name} · {pending.months} bulan ·{" "}
                <span className="font-mono text-zinc-400">{pending.number}</span>
              </p>
            </div>
            <div className="text-right">
              <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-zinc-500">Transfer tepat</p>
              <p className="font-display text-5xl text-emerald-400" data-testid="invoice-total">
                {rupiah(pending.total as number)}
              </p>
              <p className="text-xs text-zinc-500">
                {rupiah(pending.amount as number)} + kode unik {pending.unique_code}
              </p>
            </div>
          </div>
          {settings?.bank_account ? (
            <div className="rounded-2xl border border-line bg-ink-3 p-4">
              <p className="text-sm text-zinc-400">Ke rekening</p>
              <p className="font-display text-3xl text-white">
                {settings.bank_name} {settings.bank_account}
              </p>
              <p className="text-sm text-zinc-300">a.n. {settings.bank_holder}</p>
            </div>
          ) : (
            <FormAlert tone="info">
              Nomor rekening belum diatur. Hubungi pengelola platform untuk info pembayaran.
            </FormAlert>
          )}
          <p className="text-sm text-zinc-400">
            Nominal dengan 3 digit terakhir membantu kami mencocokkan transfer kamu. Paket aktif setelah dana masuk dan
            dikonfirmasi (biasanya kurang dari 1×24 jam).
          </p>
          <div className="flex flex-wrap gap-3">
            {pending.claimed_at ? (
              <span className="rounded-full border border-emerald-500/45 bg-emerald-500/15 px-4 py-2 text-sm text-emerald-400">
                Kamu sudah konfirmasi transfer · sedang dicek
              </span>
            ) : (
              <form action={claimInvoiceAction}>
                <SubmitButton variant="success">Saya sudah transfer</SubmitButton>
              </form>
            )}
            {wa ? (
              <a
                href={`https://wa.me/${wa}?text=${waText}`}
                target="_blank"
                rel="noreferrer"
                className={buttonClass("outline")}
              >
                <MessageCircle className="size-4" /> Kirim bukti via WhatsApp
              </a>
            ) : null}
            <form action={cancelInvoiceAction}>
              <SubmitButton variant="ghost">Batalkan tagihan</SubmitButton>
            </form>
          </div>
        </Card>
      ) : null}

      {owner ? (
        <form action={createInvoiceAction} className="space-y-6">
          <p className="font-display text-3xl uppercase text-white">
            {pending
              ? "Ganti pilihan paket"
              : state.phase === "trial"
                ? "Pilih paket setelah trial"
                : "Bayar / perpanjang"}
          </p>
          <div className="grid gap-4 lg:grid-cols-3">
            {PLAN_LIST.map((p) => (
              <label
                key={p.id}
                className="flex cursor-pointer flex-col rounded-3xl border border-line bg-ink-2 p-5 transition has-[:checked]:border-pole-red has-[:checked]:glow-red"
              >
                <span className="flex items-center justify-between">
                  <span className="font-display text-3xl uppercase text-white">{p.name}</span>
                  <input
                    type="radio"
                    name="plan"
                    value={p.id}
                    defaultChecked={p.id === (state.phase === "trial" ? "pro" : state.plan)}
                    className="size-5 accent-pole-red"
                  />
                </span>
                <span className="mt-2 font-display text-4xl text-white">
                  {rupiah(p.price)}
                  <span className="ml-1 font-sans text-sm text-zinc-500">/bulan</span>
                </span>
                <ul className="mt-4 space-y-1.5">
                  {planFeatures(p).map((f) => (
                    <li key={f} className="flex items-start gap-2 text-sm text-zinc-300">
                      <Check className="mt-0.5 size-4 shrink-0 text-emerald-400" /> {f}
                    </li>
                  ))}
                </ul>
              </label>
            ))}
          </div>
          <div className="flex flex-wrap items-end gap-4">
            <Field label="Lama langganan" htmlFor="months">
              <Select id="months" name="months" defaultValue="1" className="w-64">
                {BILLING_PERIODS.map((b) => (
                  <option key={b.months} value={b.months}>
                    {b.label}
                  </option>
                ))}
              </Select>
            </Field>
            <SubmitButton pendingLabel="Membuat tagihan…">Buat tagihan</SubmitButton>
          </div>
          <p className="text-xs text-zinc-500">
            Turun ke paket yang lebih kecil: cabang/capster yang sudah ada tetap tersimpan, tapi tidak bisa menambah
            yang baru, dan fitur Pro (poin & membership, home service, domain sendiri) dimatikan.
          </p>
        </form>
      ) : null}

      {history.length ? (
        <div className="mt-12">
          <p className="mb-3 font-display text-3xl uppercase text-white">Riwayat</p>
          <ul className="divide-y divide-line rounded-3xl border border-line">
            {history.map((i) => (
              <li key={i.id as string} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm">
                <span className="text-zinc-300">
                  <span className="font-mono text-zinc-500">{i.number}</span> ·{" "}
                  {PLANS[isPlanId(i.plan) ? i.plan : "basic"].name} {i.months} bln
                </span>
                <span className={i.status === "paid" ? "text-emerald-400" : "text-zinc-500"}>
                  {i.status === "paid"
                    ? `Lunas ${fmt(i.paid_at as string)} · s/d ${fmt(i.period_end as string)}`
                    : "Dibatalkan"}
                </span>
                <span className="font-mono text-white">{rupiah(i.total as number)}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
