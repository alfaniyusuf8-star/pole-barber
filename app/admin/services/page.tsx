import type { Metadata } from "next";
import { Suspense } from "react";
import { getAdminScope, type SP } from "@/lib/admin";
import { minutesLabel, rupiah } from "@/lib/format";
import type { Branch, BranchServicePrice, Service } from "@/lib/types";
import { saveBranchPrices, saveService } from "@/app/actions/admin";
import { AdminFlash, AdminHeader, BackInput } from "@/components/admin/ui";
import { Badge } from "@/components/ui/badge";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/field";
import { Card, Skeleton } from "@/components/ui/misc";
import { SubmitButton } from "@/components/ui/submit-button";

export const metadata: Metadata = { title: "Layanan & harga" };
type SearchParams = Promise<SP>;

export default function AdminServicesPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<Skeleton className="h-[40rem]" />}>
      <ServicesView searchParams={searchParams} />
    </Suspense>
  );
}

async function ServicesView({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const scope = await getAdminScope(sp);
  const { admin, branches, isSuper, scopeBranchId } = scope;
  const [servicesRes, pricesRes] = await Promise.all([
    admin.from("services").select("*").eq("tenant_id", scope.tenantId).order("sort_order"),
    admin.from("branch_service_prices").select("*").eq("tenant_id", scope.tenantId),
  ]);
  const services = ((servicesRes.data ?? []) as Service[]).filter(
    (s) => s.branch_id === null || branches.some((b) => b.id === s.branch_id),
  );
  const prices = (pricesRes.data ?? []) as BranchServicePrice[];
  const priceOf = (branchId: string, serviceId: string) =>
    prices.find((p) => p.branch_id === branchId && p.service_id === serviceId);

  return (
    <div>
      <AdminHeader eyebrow="Katalog" title="Layanan & harga" />
      <AdminFlash sp={sp} />
      <p className="mb-6 max-w-3xl text-sm text-zinc-400">
        Harga dasar berlaku di semua cabang. Isi kolom harga cabang untuk menimpa (harga per-cabang); kosongkan untuk
        kembali ke harga dasar. Harga home service kosong = otomatis 1,5× harga cabang (dibulatkan ke ribuan).
      </p>
      <div className="space-y-4">
        {services.map((s) => {
          const editableBase = isSuper || s.branch_id === scopeBranchId;
          const matrixBranches = branches.filter((b) => s.branch_id === null || s.branch_id === b.id);
          return (
            <details key={s.id} className="rounded-3xl border border-line bg-ink-2">
              <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 p-5 [&::-webkit-details-marker]:hidden">
                <div>
                  <p className="font-display text-3xl uppercase leading-none text-white">{s.name}</p>
                  <p className="font-mono text-xs text-zinc-500">
                    {s.category} · {minutesLabel(s.duration_min)} · dasar {rupiah(s.base_price)}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {s.branch_id ? (
                    <Badge tone="red">Eksklusif {branches.find((b) => b.id === s.branch_id)?.name}</Badge>
                  ) : (
                    <Badge tone="blue">Global</Badge>
                  )}
                  {s.home_service_available ? <Badge tone="blue">Home service</Badge> : null}
                  <Badge tone={s.is_active ? "green" : "zinc"} dot>
                    {s.is_active ? "Aktif" : "Nonaktif"}
                  </Badge>
                </div>
              </summary>
              <div className="grid gap-6 border-t border-line p-5 xl:grid-cols-2">
                <div>
                  <p className="mb-3 font-mono text-[11px] uppercase tracking-[0.2em] text-zinc-500">Data layanan</p>
                  {editableBase ? (
                    <ServiceForm service={s} branches={branches} isSuper={isSuper} scopeBranchId={scopeBranchId} />
                  ) : (
                    <p className="text-sm text-zinc-400">
                      Layanan global — hanya super admin yang bisa mengubah data dasarnya.
                    </p>
                  )}
                </div>
                <form action={saveBranchPrices} className="space-y-3">
                  <BackInput value="/admin/services" />
                  <input type="hidden" name="service_id" value={s.id} />
                  <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-zinc-500">Harga per cabang</p>
                  {matrixBranches.map((b: Branch) => {
                    const p = priceOf(b.id, s.id);
                    return (
                      <div
                        key={b.id}
                        className="grid grid-cols-[1fr_1fr_1fr_auto] items-end gap-2 rounded-2xl border border-line bg-ink-3 p-3"
                      >
                        <input type="hidden" name="branch_ids" value={b.id} />
                        <p className="self-center font-display text-2xl uppercase leading-none text-white">{b.name}</p>
                        <Field label="Harga" htmlFor={`p-${s.id}-${b.id}`}>
                          <Input
                            id={`p-${s.id}-${b.id}`}
                            name={`price_${b.id}`}
                            inputMode="numeric"
                            defaultValue={p?.price ?? ""}
                            placeholder={String(s.base_price)}
                          />
                        </Field>
                        <Field label="Home" htmlFor={`h-${s.id}-${b.id}`}>
                          <Input
                            id={`h-${s.id}-${b.id}`}
                            name={`home_${b.id}`}
                            inputMode="numeric"
                            defaultValue={p?.home_service_price ?? ""}
                            placeholder="auto"
                          />
                        </Field>
                        <Checkbox
                          name={`avail_${b.id}`}
                          label="Tersedia"
                          defaultChecked={p?.is_available ?? true}
                          className="pb-3"
                        />
                      </div>
                    );
                  })}
                  <SubmitButton variant="blue" size="sm" pendingLabel="Menyimpan…">
                    Simpan harga cabang
                  </SubmitButton>
                </form>
              </div>
            </details>
          );
        })}
      </div>
      <Card className="mt-6 border-dashed">
        <p className="mb-4 font-display text-3xl uppercase leading-none text-white">Tambah layanan</p>
        <ServiceForm branches={branches} isSuper={isSuper} scopeBranchId={scopeBranchId} />
      </Card>
    </div>
  );
}

function ServiceForm({
  service,
  branches,
  isSuper,
  scopeBranchId,
}: {
  service?: Service;
  branches: Branch[];
  isSuper: boolean;
  scopeBranchId: string | null;
}) {
  const s = service;
  const key = s?.id ?? "new";
  return (
    <form action={saveService} className="grid gap-3 sm:grid-cols-2">
      <BackInput value="/admin/services" />
      {s ? <input type="hidden" name="id" value={s.id} /> : null}
      <Field label="Nama" htmlFor={`sn-${key}`}>
        <Input id={`sn-${key}`} name="name" defaultValue={s?.name} required />
      </Field>
      <Field label="Slug" htmlFor={`ss-${key}`} hint="otomatis">
        <Input id={`ss-${key}`} name="slug" defaultValue={s?.slug} className="font-mono" />
      </Field>
      <Field label="Kategori" htmlFor={`sc-${key}`}>
        <Input id={`sc-${key}`} name="category" defaultValue={s?.category ?? "haircut"} />
      </Field>
      <Field label="Cakupan" htmlFor={`sb-${key}`}>
        <Select id={`sb-${key}`} name="branch_id" defaultValue={s?.branch_id ?? (isSuper ? "" : (scopeBranchId ?? ""))}>
          {isSuper ? <option value="">Global (semua cabang)</option> : null}
          {branches.map((b) => (
            <option key={b.id} value={b.id}>
              Eksklusif {b.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Durasi (menit)" htmlFor={`sd-${key}`}>
        <Input
          id={`sd-${key}`}
          name="duration_min"
          type="number"
          min={10}
          max={240}
          step={5}
          defaultValue={s?.duration_min ?? 30}
        />
      </Field>
      <Field label="Harga dasar" htmlFor={`sp-${key}`}>
        <Input id={`sp-${key}`} name="base_price" inputMode="numeric" defaultValue={s?.base_price ?? ""} required />
      </Field>
      <Field label="Deskripsi" htmlFor={`sde-${key}`} className="sm:col-span-2">
        <Textarea id={`sde-${key}`} name="description" defaultValue={s?.description} className="min-h-16" />
      </Field>
      <Field label="Urutan" htmlFor={`so-${key}`}>
        <Input id={`so-${key}`} name="sort_order" type="number" defaultValue={s?.sort_order ?? 0} />
      </Field>
      <div className="flex flex-col justify-end gap-3">
        <Checkbox
          name="home_service_available"
          label="Bisa home service"
          defaultChecked={s?.home_service_available ?? false}
        />
        <Checkbox name="is_active" label="Aktif" defaultChecked={s?.is_active ?? true} />
      </div>
      <div className="sm:col-span-2">
        <SubmitButton size="sm" pendingLabel="Menyimpan…">
          {s ? "Simpan layanan" : "Tambah layanan"}
        </SubmitButton>
      </div>
    </form>
  );
}
