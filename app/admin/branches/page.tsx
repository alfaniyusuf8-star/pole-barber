import type { Metadata } from "next";
import { Suspense } from "react";
import { getAdminScope, type SP } from "@/lib/admin";
import { rupiah } from "@/lib/format";
import { tzLabel } from "@/lib/time";
import type { Branch } from "@/lib/types";
import { saveBranch } from "@/app/actions/admin";
import { AdminFlash, AdminHeader, BackInput } from "@/components/admin/ui";
import { Badge } from "@/components/ui/badge";
import { Checkbox, Field, Input, Select } from "@/components/ui/field";
import { Card, Skeleton } from "@/components/ui/misc";
import { SubmitButton } from "@/components/ui/submit-button";

export const metadata: Metadata = { title: "Cabang" };
type SearchParams = Promise<SP>;

const TIMEZONES = [
  ["Asia/Jakarta", "WIB — Asia/Jakarta"],
  ["Asia/Pontianak", "WIB — Asia/Pontianak"],
  ["Asia/Makassar", "WITA — Asia/Makassar"],
  ["Asia/Jayapura", "WIT — Asia/Jayapura"],
] as const;

export default function AdminBranchesPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<Skeleton className="h-[40rem]" />}>
      <BranchesView searchParams={searchParams} />
    </Suspense>
  );
}

async function BranchesView({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const scope = await getAdminScope(sp);
  return (
    <div>
      <AdminHeader eyebrow="Multi-cabang" title="Cabang" />
      <AdminFlash sp={sp} />
      <div className="space-y-4">
        {scope.branches.map((b) => (
          <details
            key={b.id}
            className="group rounded-3xl border border-line bg-ink-2"
            open={scope.branches.length === 1}
          >
            <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 p-5 [&::-webkit-details-marker]:hidden">
              <div>
                <p className="font-display text-4xl uppercase leading-none text-white">{b.name}</p>
                <p className="font-mono text-xs text-zinc-500">
                  /{b.slug} · {b.city} · {b.open_time.slice(0, 5)}–{b.close_time.slice(0, 5)} {tzLabel(b.timezone)} ·
                  slot {b.slot_minutes} mnt
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Badge tone={b.is_active ? "green" : "zinc"} dot>
                  {b.is_active ? "Aktif" : "Nonaktif"}
                </Badge>
                <Badge tone={b.home_service_enabled ? "blue" : "zinc"}>
                  Home service {b.home_service_enabled ? `· ${rupiah(b.home_service_fee)}` : "off"}
                </Badge>
              </div>
            </summary>
            <div className="border-t border-line p-5">
              <BranchForm branch={b} />
            </div>
          </details>
        ))}
        {scope.isSuper ? (
          <Card className="border-dashed">
            <p className="mb-4 font-display text-3xl uppercase leading-none text-white">Tambah cabang</p>
            <BranchForm />
          </Card>
        ) : null}
      </div>
    </div>
  );
}

function BranchForm({ branch }: { branch?: Branch }) {
  const b = branch;
  return (
    <form action={saveBranch} className="grid gap-4 md:grid-cols-3">
      <BackInput value="/admin/branches" />
      {b ? <input type="hidden" name="id" value={b.id} /> : null}
      <Field label="Nama" htmlFor={`n-${b?.id ?? "new"}`}>
        <Input id={`n-${b?.id ?? "new"}`} name="name" defaultValue={b?.name} required />
      </Field>
      <Field label="Slug URL" htmlFor={`s-${b?.id ?? "new"}`} hint="otomatis dari nama">
        <Input id={`s-${b?.id ?? "new"}`} name="slug" defaultValue={b?.slug} className="font-mono" />
      </Field>
      <Field label="Kota" htmlFor={`c-${b?.id ?? "new"}`}>
        <Input id={`c-${b?.id ?? "new"}`} name="city" defaultValue={b?.city} />
      </Field>
      <Field label="Alamat" htmlFor={`a-${b?.id ?? "new"}`} className="md:col-span-2">
        <Input id={`a-${b?.id ?? "new"}`} name="address" defaultValue={b?.address} />
      </Field>
      <Field label="Telepon / WA" htmlFor={`p-${b?.id ?? "new"}`}>
        <Input id={`p-${b?.id ?? "new"}`} name="phone" defaultValue={b?.phone ?? ""} />
      </Field>
      <Field label="Link Google Maps" htmlFor={`m-${b?.id ?? "new"}`} className="md:col-span-2">
        <Input id={`m-${b?.id ?? "new"}`} name="maps_url" type="url" defaultValue={b?.maps_url ?? ""} />
      </Field>
      <Field label="Zona waktu" htmlFor={`tz-${b?.id ?? "new"}`}>
        <Select id={`tz-${b?.id ?? "new"}`} name="timezone" defaultValue={b?.timezone ?? "Asia/Jakarta"}>
          {TIMEZONES.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Jam buka" htmlFor={`o-${b?.id ?? "new"}`}>
        <Input
          id={`o-${b?.id ?? "new"}`}
          name="open_time"
          type="time"
          defaultValue={b?.open_time.slice(0, 5) ?? "10:00"}
        />
      </Field>
      <Field label="Jam tutup" htmlFor={`cl-${b?.id ?? "new"}`}>
        <Input
          id={`cl-${b?.id ?? "new"}`}
          name="close_time"
          type="time"
          defaultValue={b?.close_time.slice(0, 5) ?? "21:00"}
        />
      </Field>
      <Field label="Grid slot" htmlFor={`sl-${b?.id ?? "new"}`}>
        <Select id={`sl-${b?.id ?? "new"}`} name="slot_minutes" defaultValue={String(b?.slot_minutes ?? 30)}>
          {[15, 20, 30, 60].map((m) => (
            <option key={m} value={m}>
              {m} menit
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Biaya transport home service" htmlFor={`f-${b?.id ?? "new"}`}>
        <Input
          id={`f-${b?.id ?? "new"}`}
          name="home_service_fee"
          inputMode="numeric"
          defaultValue={b?.home_service_fee ?? 0}
        />
      </Field>
      <Field label="Urutan" htmlFor={`so-${b?.id ?? "new"}`}>
        <Input id={`so-${b?.id ?? "new"}`} name="sort_order" type="number" defaultValue={b?.sort_order ?? 0} />
      </Field>
      <div className="flex flex-col justify-end gap-3 md:col-span-3 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap gap-6">
          <Checkbox
            name="home_service_enabled"
            label="Layani home service"
            defaultChecked={b?.home_service_enabled ?? false}
          />
          <Checkbox name="is_active" label="Cabang aktif" defaultChecked={b?.is_active ?? true} />
        </div>
        <SubmitButton pendingLabel="Menyimpan…">{b ? "Simpan cabang" : "Tambah cabang"}</SubmitButton>
      </div>
    </form>
  );
}
