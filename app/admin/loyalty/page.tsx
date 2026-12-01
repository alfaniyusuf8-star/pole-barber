import type { Metadata } from "next";
import { Suspense } from "react";
import { getAdminScope, type SP } from "@/lib/admin";
import { saveLoyaltySettings } from "@/app/actions/loyalty";
import { PLANS, subscriptionState } from "@/lib/plans";
import { AdminFlash, AdminHeader } from "@/components/admin/ui";
import { Checkbox, Field, Input, Select } from "@/components/ui/field";
import { Card, Skeleton } from "@/components/ui/misc";
import { SubmitButton } from "@/components/ui/submit-button";

export const metadata: Metadata = { title: "Loyalitas" };
type SearchParams = Promise<SP>;

export default function AdminLoyaltyPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<Skeleton className="h-[36rem]" />}>
      <LoyaltyView searchParams={searchParams} />
    </Suspense>
  );
}

async function LoyaltyView({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const scope = await getAdminScope(sp);
  const [{ data: t }, { data: services }] = await Promise.all([
    scope.admin
      .from("tenants")
      .select(
        "status, plan, trial_ends_at, paid_until, loyalty_stamps_enabled, loyalty_points_enabled, stamp_goal, stamp_reward_label, stamp_reward_percent, stamp_reward_max, stamp_expiry_days",
      )
      .eq("id", scope.tenantId)
      .single(),
    scope.admin
      .from("services")
      .select("id, name, earns_stamp, is_active")
      .eq("tenant_id", scope.tenantId)
      .order("sort_order"),
  ]);
  const locked = !scope.isSuper;
  const pointsAllowed = t ? PLANS[subscriptionState(t).plan].points : false;

  return (
    <div className="max-w-4xl">
      <AdminHeader eyebrow="Pelanggan setia" title="Loyalitas" />
      <AdminFlash sp={sp} />
      {locked ? (
        <p className="mb-6 text-sm text-zinc-400">Hanya owner toko yang bisa mengubah pengaturan ini.</p>
      ) : null}
      <form action={saveLoyaltySettings} className="space-y-6">
        <fieldset disabled={locked} className="space-y-6">
          <Card className="space-y-5">
            <Checkbox
              name="stamps"
              defaultChecked={t?.loyalty_stamps_enabled}
              label="Aktifkan kartu stamp — 1 stamp setiap selesai potong"
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Stamp untuk 1 hadiah" htmlFor="goal" hint="3–30">
                <Input id="goal" name="goal" type="number" min={3} max={30} defaultValue={t?.stamp_goal} required />
              </Field>
              <Field label="Nama hadiah" htmlFor="label" hint="tampil di kartu pelanggan">
                <Input id="label" name="label" defaultValue={t?.stamp_reward_label} required maxLength={60} />
              </Field>
              <Field label="Potongan harga (%)" htmlFor="percent" hint="100 = gratis">
                <Input
                  id="percent"
                  name="percent"
                  type="number"
                  min={1}
                  max={100}
                  defaultValue={t?.stamp_reward_percent}
                  required
                />
              </Field>
              <Field label="Maksimal potongan (Rp)" htmlFor="max" hint="kosong = tanpa batas">
                <Input
                  id="max"
                  name="max"
                  inputMode="numeric"
                  defaultValue={t?.stamp_reward_max ?? ""}
                  placeholder="mis. 100000"
                />
              </Field>
              <Field label="Masa berlaku stamp & voucher" htmlFor="expiry">
                <Select
                  id="expiry"
                  name="expiry"
                  defaultValue={t?.stamp_expiry_days ? String(t.stamp_expiry_days) : ""}
                >
                  <option value="">Tidak hangus</option>
                  <option value="90">3 bulan</option>
                  <option value="180">6 bulan</option>
                  <option value="365">1 tahun</option>
                </Select>
              </Field>
            </div>
            <div>
              <p className="mb-2 font-mono text-[11px] uppercase tracking-[0.2em] text-zinc-500">
                Layanan yang dapat stamp
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                {(services ?? []).map((s) => (
                  <Checkbox
                    key={s.id as string}
                    name={`earns_${s.id}`}
                    defaultChecked={s.earns_stamp as boolean}
                    label={`${s.name}${s.is_active ? "" : " (nonaktif)"}`}
                  />
                ))}
              </div>
            </div>
          </Card>

          <Card className="space-y-3">
            <Checkbox
              name="points"
              disabled={!pointsAllowed && !t?.loyalty_points_enabled}
              defaultChecked={t?.loyalty_points_enabled}
              label="Aktifkan poin & tier membership (Bronze → Platinum)"
            />
            <p className="text-sm text-zinc-400">
              1 poin per Rp1.000, tier naik otomatis dengan diskon & pengali poin, membership berbayar, dan bonus
              referral. Atur tier di menu Membership. Kalau dimatikan, diskon tier & membership berbayar tidak berlaku
              lagi (poin yang sudah terkumpul tetap tersimpan).
            </p>
          </Card>
        </fieldset>
        {!locked ? <SubmitButton pendingLabel="Menyimpan…">Simpan pengaturan</SubmitButton> : null}
      </form>
    </div>
  );
}
