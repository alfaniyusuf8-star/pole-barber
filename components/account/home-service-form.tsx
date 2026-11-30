"use client";

import { useActionState, useMemo, useState } from "react";
import { requestHomeServiceAction, type FormState } from "@/app/actions/customer";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/misc";
import { SubmitButton } from "@/components/ui/submit-button";
import { rupiah } from "@/lib/format";
import { addDays, dateInTz, minutesToTime, timeToMinutes, tzLabel } from "@/lib/time";
import type { Branch, CatalogItem } from "@/lib/types";

export function HomeServiceForm({
  branches,
  catalog,
  defaults,
  serverNow,
}: {
  branches: Branch[];
  catalog: CatalogItem[];
  defaults: { name: string; phone: string };
  serverNow: string;
}) {
  const [state, action] = useActionState<FormState, FormData>(requestHomeServiceAction, null);
  const [branchId, setBranchId] = useState(branches[0]?.id ?? "");
  const branch = branches.find((b) => b.id === branchId);
  const services = useMemo(
    () => catalog.filter((c) => c.branch_id === branchId && c.home_service_available),
    [catalog, branchId],
  );
  const [serviceId, setServiceId] = useState(services[0]?.service_id ?? "");
  const service = services.find((s) => s.service_id === serviceId) ?? services[0];
  const [people, setPeople] = useState(1);

  const minDate = branch ? addDays(dateInTz(new Date(serverNow), branch.timezone), 1) : "";
  const maxDate = branch ? addDays(minDate, 29) : "";
  const times = useMemo(() => {
    if (!branch) return [];
    const out: string[] = [];
    for (let t = timeToMinutes(branch.open_time); t < timeToMinutes(branch.close_time); t += 30)
      out.push(minutesToTime(t));
    return out;
  }, [branch]);

  const total = service && branch ? service.home_service_price * people + branch.home_service_fee : 0;

  if (branches.length === 0) {
    return <FormAlert tone="info">Belum ada cabang yang membuka home service.</FormAlert>;
  }

  return (
    <form action={action} className="grid gap-5 lg:grid-cols-[1.5fr_1fr]">
      <div className="space-y-4">
        {state?.error ? <FormAlert tone="error">{state.error}</FormAlert> : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Cabang terdekat" htmlFor="hs-branch">
            <Select
              id="hs-branch"
              name="branch_id"
              value={branchId}
              onChange={(e) => {
                setBranchId(e.target.value);
                const first = catalog.find((c) => c.branch_id === e.target.value && c.home_service_available);
                setServiceId(first?.service_id ?? "");
              }}
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} — {b.city}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Layanan" htmlFor="hs-service">
            <Select
              id="hs-service"
              name="service_id"
              value={service?.service_id ?? ""}
              onChange={(e) => setServiceId(e.target.value)}
            >
              {services.map((s) => (
                <option key={s.service_id} value={s.service_id}>
                  {s.name} — {rupiah(s.home_service_price)}/orang
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Tanggal" htmlFor="hs-date" hint="min. besok">
            <Input id="hs-date" name="date" type="date" required min={minDate} max={maxDate} defaultValue={minDate} />
          </Field>
          <Field label={`Jam (${branch ? tzLabel(branch.timezone) : ""})`} htmlFor="hs-time">
            <Select id="hs-time" name="time" defaultValue={times.includes("10:00") ? "10:00" : times[0]}>
              {times.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Jumlah orang" htmlFor="hs-people">
            <Input
              id="hs-people"
              name="people_count"
              type="number"
              min={1}
              max={10}
              value={people}
              onChange={(e) => setPeople(Math.min(10, Math.max(1, Number(e.target.value) || 1)))}
            />
          </Field>
          <Field label="Nomor HP kontak" htmlFor="hs-phone">
            <Input
              id="hs-phone"
              name="contact_phone"
              type="tel"
              required
              defaultValue={defaults.phone}
              placeholder="0812…"
            />
          </Field>
        </div>
        <Field label="Nama kontak" htmlFor="hs-name">
          <Input id="hs-name" name="contact_name" required defaultValue={defaults.name} />
        </Field>
        <Field label="Alamat lengkap" htmlFor="hs-address">
          <Textarea
            id="hs-address"
            name="address"
            required
            minLength={10}
            placeholder="Jalan, nomor, RT/RW, kelurahan, kecamatan"
          />
        </Field>
        <Field label="Patokan / akses" htmlFor="hs-note-addr" hint="opsional">
          <Input id="hs-note-addr" name="address_note" placeholder="Mis. pagar hitam, parkir di depan minimarket" />
        </Field>
        <Field label="Catatan" htmlFor="hs-note" hint="opsional">
          <Textarea
            id="hs-note"
            name="customer_note"
            placeholder="Mis. 1 dewasa + 1 anak, butuh colokan listrik"
            className="min-h-20"
          />
        </Field>
      </div>

      <aside className="h-fit space-y-4 rounded-[2rem] border border-pole-blue/70 bg-ink-2 p-6 glow-blue lg:sticky lg:top-24">
        <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-zinc-400">Estimasi biaya</p>
        <div className="space-y-2 font-mono text-sm">
          <div className="flex justify-between text-zinc-300">
            <span>
              {service?.name ?? "—"} × {people}
            </span>
            <span>{rupiah((service?.home_service_price ?? 0) * people)}</span>
          </div>
          <div className="flex justify-between text-zinc-300">
            <span>Transport cabang</span>
            <span>{rupiah(branch?.home_service_fee ?? 0)}</span>
          </div>
          <div className="flex items-end justify-between border-t border-white/10 pt-3">
            <span className="text-zinc-400">Total</span>
            <span className="font-display text-5xl leading-none text-white" data-testid="hs-total">
              {rupiah(total)}
            </span>
          </div>
        </div>
        <p className="text-xs text-zinc-500">
          Harga khusus home service. Admin cabang mengonfirmasi jadwal & menugaskan capster; total final bisa
          disesuaikan (mis. jarak jauh).
        </p>
        <SubmitButton variant="blue" size="lg" className="w-full" pendingLabel="Mengirim…">
          Kirim request
        </SubmitButton>
      </aside>
    </form>
  );
}
