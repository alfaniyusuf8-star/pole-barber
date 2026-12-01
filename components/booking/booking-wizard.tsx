"use client";

import Link from "next/link";
import { useActionState, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ArrowLeft, Check, Clock, MapPin, Scissors, Sparkles, UserRound, Users } from "lucide-react";
import { createBookingAction, type BookingActionState } from "@/app/actions/booking";
import { useLiveBoard } from "@/components/realtime/use-live-board";
import { SlotGrid, SlotLegend } from "@/components/booking/slot-grid";
import { Badge, CapsterStatusBadge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { Label, Textarea } from "@/components/ui/field";
import { CapsterAvatar, FormAlert } from "@/components/ui/misc";
import { SubmitButton } from "@/components/ui/submit-button";
import { getBrowserSupabase } from "@/lib/supabase/client";
import { buildSlots, summarizeSlots, type BusyRange } from "@/lib/slots";
import { cn, minutesLabel, rupiah } from "@/lib/format";
import { addDays, dateInTz, dayChipLabel, formatDateLong, timeInTz, timeToMinutes, tzLabel } from "@/lib/time";
import type { Branch, Capster, CatalogItem, QueueCount, StampVoucher } from "@/lib/types";

type Step = "branch" | "service" | "capster" | "time" | "confirm";
const STEPS: { key: Step; label: string }[] = [
  { key: "branch", label: "Cabang" },
  { key: "service", label: "Layanan" },
  { key: "capster", label: "Capster" },
  { key: "time", label: "Jam" },
  { key: "confirm", label: "Konfirmasi" },
];
const DAYS_AHEAD = 14;

export interface WizardInitial {
  branch?: string;
  service?: string;
  capster?: string;
  date?: string;
  time?: string;
}

export interface BookingWizardProps {
  branches: Branch[];
  catalog: CatalogItem[];
  capsters: Capster[];
  queue: QueueCount[];
  initial: WizardInitial;
  isLoggedIn: boolean;
  discountPercent: number;
  tierName: string | null;
  serverNow: string;
  basePath: string;
  surface: "light" | "dark";
  tenantId: string;
  vouchers: StampVoucher[];
}

export function BookingWizard(props: BookingWizardProps) {
  const { branches, catalog, isLoggedIn, discountPercent, tierName, basePath, surface } = props;
  const { capsters, queue } = useLiveBoard(
    props.capsters,
    props.queue,
    `wizard-${basePath.replace(/[^a-z0-9]/gi, "") || "home"}`,
    props.tenantId,
  );

  // ---- state awal dari URL (redirect-aware setelah login) ----
  const [init] = useState(() => resolveInitial(props));
  const [branchId, setBranchId] = useState<string | null>(init.branchId);
  const [serviceId, setServiceId] = useState<string | null>(init.serviceId);
  const [capsterChoice, setCapsterChoice] = useState<string | null>(init.capster);
  const [date, setDate] = useState<string | null>(init.date);
  const [time, setTime] = useState<string | null>(init.time);
  const [step, setStep] = useState<Step>(init.step);
  const [notes, setNotes] = useState("");
  const [now, setNow] = useState(() => new Date(props.serverNow).getTime());

  const [busy, setBusy] = useState<{ key: string; ranges: BusyRange[] } | null>(null);
  const [busyError, setBusyError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const [state, formAction] = useActionState<BookingActionState, FormData>(createBookingAction, null);
  const panelRef = useRef<HTMLDivElement>(null);

  // ---- turunan ----
  const branch = branches.find((b) => b.id === branchId) ?? null;
  const services = useMemo(() => catalog.filter((c) => c.branch_id === branchId), [catalog, branchId]);
  const service = services.find((s) => s.service_id === serviceId) ?? null;
  const branchCapsters = capsters.filter((c) => c.branch_id === branchId);
  const capster =
    capsterChoice && capsterChoice !== "any" ? (capsters.find((c) => c.id === capsterChoice) ?? null) : null;
  const today = branch ? dateInTz(new Date(now), branch.timezone) : null;
  const dates = today ? Array.from({ length: DAYS_AHEAD }, (_, i) => addDays(today, i)) : [];
  const busyKey = branchId && date ? `${branchId}|${date}` : null;
  const slotsLoading = busyKey !== null && busy?.key !== busyKey;

  // Murah (≤ 48 slot): dihitung ulang tiap render, tanpa memo manual.
  const slots =
    !branch || !service || !date || !capsterChoice || slotsLoading
      ? []
      : buildSlots({
          date,
          timeZone: branch.timezone,
          openTime: branch.open_time,
          closeTime: branch.close_time,
          slotMinutes: branch.slot_minutes,
          durationMin: service.duration_min,
          capsterIds:
            capsterChoice === "any"
              ? capsters.filter((c) => c.branch_id === branch.id).map((c) => c.id)
              : [capsterChoice],
          busy: busy?.ranges ?? [],
          now: new Date(now),
        });
  const slot = slots.find((s) => s.time === time && s.state === "available") ?? null;
  const slotSummary = summarizeSlots(slots);

  // Voucher stamp (kartu penuh) menggantikan diskon tier kalau lebih besar.
  const [voucherId, setVoucherId] = useState<string>("");
  const voucher = props.vouchers.find((v) => v.id === voucherId) ?? null;
  const tierDiscount = service ? Math.floor((service.price * discountPercent) / 100) : 0;
  const voucherDiscount =
    service && voucher
      ? Math.min(
          service.price,
          Math.floor((service.price * voucher.percent) / 100),
          voucher.max_amount ?? Number.POSITIVE_INFINITY,
        )
      : 0;
  const discount = Math.max(tierDiscount, voucherDiscount);
  const total = service ? service.price - discount : 0;

  // ---- jam berjalan (tanpa setState sinkron di effect) ----
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, []);

  // ---- ambil slot terisi (RPC SECURITY DEFINER, data minimal) ----
  useEffect(() => {
    if (!busyKey || !branchId || !date) return;
    let ignore = false;
    getBrowserSupabase()
      .rpc("get_branch_day_bookings", { p_branch_id: branchId, p_date: date })
      .then(({ data, error }) => {
        if (ignore) return;
        if (error) {
          setBusyError("Gagal memuat jadwal. Coba muat ulang.");
          setBusy({ key: busyKey, ranges: [] });
        } else {
          setBusyError(null);
          setBusy({ key: busyKey, ranges: (data ?? []) as BusyRange[] });
        }
      });
    return () => {
      ignore = true;
    };
  }, [busyKey, branchId, date, refreshTick]);

  // refresh berkala saat user sedang memilih jam
  useEffect(() => {
    if (step !== "time" && step !== "confirm") return;
    const t = window.setInterval(() => setRefreshTick((x) => x + 1), 60_000);
    return () => window.clearInterval(t);
  }, [step]);

  function goto(next: Step) {
    setStep(next);
    requestAnimationFrame(() => panelRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }));
  }

  function chooseBranch(id: string) {
    setBranchId(id);
    if (!catalog.some((c) => c.branch_id === id && c.service_id === serviceId)) setServiceId(null);
    setCapsterChoice(null);
    setTime(null);
    setDate(null);
    goto(serviceId && catalog.some((c) => c.branch_id === id && c.service_id === serviceId) ? "capster" : "service");
  }
  function chooseService(id: string) {
    setServiceId(id);
    setTime(null);
    goto(capsterChoice ? "time" : "capster");
  }
  function chooseCapster(id: string) {
    setCapsterChoice(id);
    setTime(null);
    if (!date && branch) setDate(defaultDate(branch, service?.duration_min ?? 30, now));
    goto("time");
  }
  function retryAfterSlotTaken() {
    setTime(null);
    setRefreshTick((x) => x + 1);
    goto("time");
  }

  const stepIndex = STEPS.findIndex((s) => s.key === step);
  const canOpen = (key: Step) => {
    if (key === "branch") return true;
    if (key === "service") return Boolean(branch);
    if (key === "capster") return Boolean(branch && service);
    if (key === "time") return Boolean(branch && service && capsterChoice);
    return Boolean(branch && service && capsterChoice && slot);
  };

  const nextUrl = (() => {
    if (!branch || !service) return basePath;
    const params = new URLSearchParams({ b: branch.slug, s: service.slug });
    params.set("c", capster ? capster.slug : "any");
    if (date) params.set("d", date);
    if (time) params.set("t", time);
    return `${basePath}?${params.toString()}#booking`;
  })();

  const light = surface === "light";

  const selectedIndex = branches.findIndex((b) => b.id === branchId);
  const orderVar = (n: number) => ({ "--o": n }) as CSSProperties;

  return (
    // Satu grid: kartu cabang + panel booking. Di HP panel muncul tepat di bawah
    // cabang yang dipilih (order CSS), di desktop melebar di bawah semua cabang.
    <div className="grid gap-3 md:grid-cols-3" role="radiogroup" aria-label="Pilih cabang">
      {branches.map((b, i) => {
        const selected = b.id === branchId;
        const q = queue[b.id];
        const inQueue = (q?.waiting ?? 0) + (q?.in_service ?? 0);
        const free = capsters.filter((c) => c.branch_id === b.id && c.status === "available").length;
        return (
          <button
            key={b.id}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => chooseBranch(b.id)}
            style={orderVar(i * 2)}
            className={cn(
              "group relative order-(--o) overflow-hidden rounded-3xl border p-5 text-left transition",
              selected
                ? "border-pole-red bg-ink text-white glow-red"
                : "border-line bg-ink-2 text-white hover:border-white/50",
              light && !selected && "shadow-[0_18px_40px_-22px_rgba(0,0,0,0.65)]",
            )}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.24em] text-zinc-400">{b.city}</p>
                <p className="mt-1 font-display text-4xl uppercase leading-none">{b.name}</p>
              </div>
              {selected ? (
                <span className="grid size-7 place-items-center rounded-full bg-pole-red text-white">
                  <Check className="size-4" />
                </span>
              ) : null}
            </div>
            <p className="mt-3 flex items-center gap-1.5 font-mono text-xs text-zinc-400">
              <Clock className="size-3.5" />
              {b.open_time.slice(0, 5)}–{b.close_time.slice(0, 5)} {tzLabel(b.timezone)}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Badge tone={inQueue > 0 ? "red" : "green"} glow dot pulse={inQueue > 0}>
                {inQueue > 0 ? `${inQueue} antri` : "Tanpa antri"}
              </Badge>
              <Badge tone="blue" glow={selected}>
                {free} capster kosong
              </Badge>
            </div>
          </button>
        );
      })}

      {/* ===================== PANEL WIZARD (embed di bawah cabang) ===================== */}
      {branch ? (
        <div
          ref={panelRef}
          style={orderVar(selectedIndex * 2 + 1)}
          className="order-(--o) mt-3 scroll-mt-24 overflow-hidden rounded-[2rem] border border-line bg-ink text-white md:order-last md:col-span-3"
        >
          {/* stepper */}
          <ol className="flex gap-1 overflow-x-auto border-b border-line px-3 py-3 sm:px-5">
            {STEPS.map((s, i) => {
              const done = i < stepIndex && canOpen(s.key);
              const active = s.key === step;
              return (
                <li key={s.key}>
                  <button
                    type="button"
                    disabled={!canOpen(s.key)}
                    onClick={() => goto(s.key)}
                    className={cn(
                      "flex items-center gap-2 whitespace-nowrap rounded-full px-3 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.16em] transition disabled:opacity-35",
                      active
                        ? "bg-white text-ink"
                        : done
                          ? "text-emerald-400 hover:bg-white/5"
                          : "text-zinc-500 hover:bg-white/5",
                    )}
                  >
                    <span
                      className={cn(
                        "grid size-5 place-items-center rounded-full border text-[10px]",
                        active ? "border-ink" : done ? "border-emerald-500" : "border-zinc-600",
                      )}
                    >
                      {done ? <Check className="size-3" /> : i + 1}
                    </span>
                    {s.label}
                  </button>
                </li>
              );
            })}
          </ol>

          <div className="p-4 sm:p-6">
            {step === "branch" ? (
              <p className="text-zinc-400">
                Cabang dipilih: <b className="text-white">{branch.name}</b>. Lanjut pilih layanan.
              </p>
            ) : null}

            {/* ---------- 2. LAYANAN ---------- */}
            {step === "service" || step === "branch" ? (
              <section aria-label="Langkah layanan">
                <StepTitle
                  icon={<Scissors className="size-5" />}
                  title="Pilih layanan"
                  sub={`Harga khusus cabang ${branch.name}`}
                />
                <div className="grid gap-3 sm:grid-cols-2">
                  {services.map((s) => {
                    const selected = s.service_id === serviceId;
                    const d = Math.floor((s.price * discountPercent) / 100);
                    return (
                      <button
                        key={s.service_id}
                        type="button"
                        onClick={() => chooseService(s.service_id)}
                        className={cn(
                          "rounded-2xl border p-4 text-left transition",
                          selected
                            ? "border-pole-blue bg-pole-blue/10 glow-blue"
                            : "border-line bg-ink-2 hover:border-white/40",
                        )}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <p className="font-display text-2xl uppercase leading-none">{s.name}</p>
                          <div className="text-right">
                            {d > 0 ? (
                              <p className="font-mono text-xs text-zinc-500 line-through">{rupiah(s.price)}</p>
                            ) : null}
                            <p className="font-mono text-base font-semibold text-white">{rupiah(s.price - d)}</p>
                          </div>
                        </div>
                        <p className="mt-2 line-clamp-2 text-sm text-zinc-400">{s.description}</p>
                        <div className="mt-3 flex flex-wrap gap-2">
                          <Badge tone="zinc">{minutesLabel(s.duration_min)}</Badge>
                          {s.is_exclusive ? (
                            <Badge tone="red" glow>
                              Eksklusif {branch.name}
                            </Badge>
                          ) : null}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            ) : null}

            {/* ---------- 3. CAPSTER ---------- */}
            {step === "capster" ? (
              <section aria-label="Langkah capster">
                <StepTitle
                  icon={<UserRound className="size-5" />}
                  title="Pilih capster"
                  sub="Status menyala real-time"
                />
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <button
                    type="button"
                    onClick={() => chooseCapster("any")}
                    className={cn(
                      "flex items-center gap-4 rounded-2xl border p-4 text-left transition",
                      capsterChoice === "any"
                        ? "border-pole-blue bg-pole-blue/10 glow-blue"
                        : "border-line bg-ink-2 hover:border-white/40",
                    )}
                  >
                    <span className="grid size-14 place-items-center rounded-full border border-pole-red/60 bg-pole-red/10 text-pole-red-hi">
                      <Users className="size-6" />
                    </span>
                    <span>
                      <span className="block font-display text-2xl uppercase leading-none">Siapa saja</span>
                      <span className="mt-1 block text-sm text-zinc-400">Slot terbanyak, dipilihkan otomatis</span>
                    </span>
                  </button>
                  {branchCapsters.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => chooseCapster(c.id)}
                      className={cn(
                        "flex items-center gap-4 rounded-2xl border p-4 text-left transition",
                        capsterChoice === c.id
                          ? "border-pole-blue bg-pole-blue/10 glow-blue"
                          : "border-line bg-ink-2 hover:border-white/40",
                      )}
                    >
                      <CapsterAvatar name={c.name} photoUrl={c.photo_url} status={c.status} />
                      <span className="min-w-0">
                        <span className="block truncate font-display text-2xl uppercase leading-none">{c.name}</span>
                        <span className="mt-1 block truncate text-xs text-zinc-400">
                          {c.specialties.slice(0, 2).join(" · ")}
                        </span>
                        <CapsterStatusBadge status={c.status} className="mt-2" />
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            ) : null}

            {/* ---------- 4. JAM ---------- */}
            {step === "time" && service ? (
              <section aria-label="Langkah jam">
                <StepTitle
                  icon={<Clock className="size-5" />}
                  title="Pilih jam"
                  sub={`Grid per ${branch.slot_minutes} menit · durasi ${minutesLabel(service.duration_min)} · ${tzLabel(branch.timezone)}`}
                />
                <div
                  className="-mx-1 mb-5 flex gap-2 overflow-x-auto px-1 pb-2"
                  role="radiogroup"
                  aria-label="Pilih tanggal"
                >
                  {dates.map((d) => {
                    const lbl = dayChipLabel(d, today!);
                    const active = d === date;
                    return (
                      <button
                        key={d}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => {
                          setDate(d);
                          setTime(null);
                        }}
                        className={cn(
                          "flex min-w-[4.75rem] flex-col items-center rounded-2xl border px-3 py-2 transition",
                          active
                            ? "border-pole-red bg-pole-red text-white glow-red"
                            : "border-line bg-ink-2 text-zinc-300 hover:border-white/40",
                        )}
                      >
                        <span className="font-mono text-[10px] uppercase tracking-[0.14em]">{lbl.top}</span>
                        <span className="font-display text-xl leading-none">{lbl.bottom}</span>
                      </button>
                    );
                  })}
                </div>
                {busyError ? <FormAlert tone="error">{busyError}</FormAlert> : null}
                {!slotsLoading ? (
                  <p className="mb-3 font-mono text-xs uppercase tracking-[0.16em] text-zinc-400">
                    <span className="text-emerald-400">{slotSummary.available} tersedia</span> ·{" "}
                    <span className="text-pole-red-hi">{slotSummary.full} penuh</span>
                    {capster ? ` · khusus ${capster.name}` : " · semua capster"}
                  </p>
                ) : null}
                <SlotGrid slots={slots} selected={time} onSelect={setTime} loading={slotsLoading} />
                <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
                  <SlotLegend />
                  <button
                    type="button"
                    disabled={!slot}
                    onClick={() => goto("confirm")}
                    className={buttonClass("primary", "md")}
                  >
                    {slot ? `Lanjut · ${time}` : "Pilih jam dulu"}
                  </button>
                </div>
                {!slotsLoading && slots.length > 0 && slotSummary.available === 0 ? (
                  <p className="mt-3 text-sm text-zinc-400">
                    {slotSummary.full === 0 ? (
                      <>Jam operasional di tanggal ini sudah lewat. Pilih tanggal lain.</>
                    ) : (
                      <>
                        Tanggal ini penuh untuk pilihanmu. Coba tanggal lain atau pilih <b>Siapa saja</b>.
                      </>
                    )}
                  </p>
                ) : null}
              </section>
            ) : null}

            {/* ---------- 5. KONFIRMASI ---------- */}
            {step === "confirm" && service && date ? (
              <section aria-label="Langkah konfirmasi">
                <StepTitle
                  icon={<Sparkles className="size-5" />}
                  title="Konfirmasi"
                  sub="Cek lagi sebelum kunci slot"
                />
                {!slot ? (
                  <FormAlert tone="error">
                    Jam {time ?? ""} sudah tidak tersedia.{" "}
                    <button type="button" className="underline" onClick={retryAfterSlotTaken}>
                      Pilih jam lain
                    </button>
                  </FormAlert>
                ) : (
                  <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
                    <dl className="divide-y divide-line rounded-2xl border border-line bg-ink-2">
                      <SummaryRow
                        label="Cabang"
                        value={branch.name}
                        extra={
                          <span className="flex items-center gap-1">
                            <MapPin className="size-3" />
                            {branch.address}
                          </span>
                        }
                      />
                      <SummaryRow label="Layanan" value={service.name} extra={minutesLabel(service.duration_min)} />
                      <SummaryRow
                        label="Capster"
                        value={capster ? capster.name : "Siapa saja"}
                        extra={capster ? capster.specialties.slice(0, 2).join(" · ") : "Dipilihkan capster yang kosong"}
                      />
                      <SummaryRow
                        label="Jadwal"
                        value={`${time} ${tzLabel(branch.timezone)}`}
                        extra={formatDateLong(slot.startsAt, branch.timezone)}
                        mono
                      />
                    </dl>
                    <div className="flex flex-col gap-4 rounded-2xl border border-pole-red/50 bg-pole-red/[0.06] p-5 glow-red">
                      <div className="space-y-1.5 font-mono text-sm">
                        <div className="flex justify-between text-zinc-300">
                          <span>Harga</span>
                          <span>{rupiah(service.price)}</span>
                        </div>
                        {discount > 0 ? (
                          <div className="flex justify-between text-emerald-400">
                            <span>
                              {voucherDiscount >= tierDiscount && voucher
                                ? `Voucher: ${voucher.label}`
                                : `Diskon ${tierName} ${discountPercent}%`}
                            </span>
                            <span>-{rupiah(discount)}</span>
                          </div>
                        ) : null}
                        <div className="flex items-end justify-between border-t border-white/10 pt-2">
                          <span className="text-zinc-400">Total di kasir</span>
                          <span className="font-display text-4xl leading-none text-white">{rupiah(total)}</span>
                        </div>
                      </div>
                      {isLoggedIn ? (
                        <form action={formAction} className="space-y-3">
                          <input type="hidden" name="branch_id" value={branch.id} />
                          <input type="hidden" name="service_id" value={service.service_id} />
                          <input type="hidden" name="capster_id" value={capster ? capster.id : ""} />
                          <input type="hidden" name="scheduled_at" value={slot.startsAt} />
                          <input type="hidden" name="voucher_id" value={voucherId} />
                          {props.vouchers.length > 0 ? (
                            <label className="flex cursor-pointer items-center gap-3 rounded-2xl border border-emerald-500/45 bg-emerald-500/15 px-4 py-3 text-sm text-emerald-300">
                              <input
                                type="checkbox"
                                className="size-4 accent-emerald-500"
                                checked={Boolean(voucherId)}
                                onChange={(e) => setVoucherId(e.target.checked ? props.vouchers[0]!.id : "")}
                                data-testid="use-voucher"
                              />
                              <span>
                                Pakai voucher <b className="text-white">{props.vouchers[0]!.label}</b>
                                {props.vouchers.length > 1 ? ` (punya ${props.vouchers.length})` : ""}
                              </span>
                            </label>
                          ) : null}
                          <div>
                            <Label htmlFor="booking-notes" hint="opsional">
                              Catatan untuk capster
                            </Label>
                            <Textarea
                              id="booking-notes"
                              name="notes"
                              maxLength={300}
                              value={notes}
                              onChange={(e) => setNotes(e.target.value)}
                              placeholder="Mis. samping tipis 2 mm, atas jangan terlalu pendek"
                              className="min-h-20"
                            />
                          </div>
                          {state?.error ? (
                            <FormAlert tone="error">
                              {state.error}{" "}
                              {state.slotTaken ? (
                                <button type="button" className="font-semibold underline" onClick={retryAfterSlotTaken}>
                                  Pilih jam lain
                                </button>
                              ) : null}
                              {state.needLogin ? (
                                <Link
                                  className="font-semibold underline"
                                  href={`/login?next=${encodeURIComponent(nextUrl)}`}
                                >
                                  Masuk lagi
                                </Link>
                              ) : null}
                            </FormAlert>
                          ) : null}
                          <SubmitButton size="lg" className="w-full" pendingLabel="Mengunci slot…">
                            Konfirmasi booking
                          </SubmitButton>
                          <p className="text-center text-xs text-zinc-500">
                            Bayar di kasir setelah potong. Kode booking + QR langsung muncul.
                          </p>
                        </form>
                      ) : (
                        <div className="space-y-3">
                          <Link
                            href={`/login?next=${encodeURIComponent(nextUrl)}`}
                            className={buttonClass("primary", "lg", "w-full")}
                          >
                            Masuk & konfirmasi
                          </Link>
                          <Link
                            href={`/register?next=${encodeURIComponent(nextUrl)}`}
                            className={buttonClass("outline", "md", "w-full")}
                          >
                            Belum punya akun? Daftar
                          </Link>
                          <p className="text-center text-xs text-zinc-500">
                            Pilihanmu tersimpan — setelah masuk kamu kembali ke langkah ini.
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </section>
            ) : null}

            {step !== "branch" && step !== "service" ? (
              <button
                type="button"
                onClick={() => goto(STEPS[Math.max(1, stepIndex - 1)].key)}
                className="mt-6 inline-flex items-center gap-2 font-mono text-xs uppercase tracking-[0.18em] text-zinc-400 hover:text-white"
              >
                <ArrowLeft className="size-4" /> Kembali
              </button>
            ) : null}
          </div>
        </div>
      ) : (
        <p
          className={cn(
            "order-last mt-3 text-center font-mono text-xs uppercase tracking-[0.2em] md:col-span-3",
            light ? "text-zinc-600" : "text-zinc-500",
          )}
        >
          ↑ Pilih cabang untuk mulai booking
        </p>
      )}
    </div>
  );
}

function StepTitle({ icon, title, sub }: { icon: ReactNode; title: string; sub?: string }) {
  return (
    <div className="mb-4 flex items-center gap-3">
      <span className="grid size-10 place-items-center rounded-full border border-pole-red/60 text-pole-red-hi">
        {icon}
      </span>
      <div>
        <h3 className="font-display text-3xl uppercase leading-none">{title}</h3>
        {sub ? <p className="mt-1 font-mono text-[11px] uppercase tracking-[0.16em] text-zinc-500">{sub}</p> : null}
      </div>
    </div>
  );
}

function SummaryRow({
  label,
  value,
  extra,
  mono,
}: {
  label: string;
  value: string;
  extra?: ReactNode;
  mono?: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-4 px-4 py-3">
      <dt className="font-mono text-[11px] uppercase tracking-[0.18em] text-zinc-500">{label}</dt>
      <dd className="text-right">
        <p
          className={cn(
            "text-white",
            mono ? "font-mono text-lg font-semibold" : "font-display text-2xl uppercase leading-none",
          )}
        >
          {value}
        </p>
        {extra ? <div className="mt-1 text-xs text-zinc-400">{extra}</div> : null}
      </dd>
    </div>
  );
}

/** Hari ini, kecuali slot terakhir hari ini sudah lewat -> besok. */
function defaultDate(branch: Branch, durationMin: number, nowMs: number): string {
  const now = new Date(nowMs);
  const today = dateInTz(now, branch.timezone);
  const nowMin = timeToMinutes(timeInTz(now, branch.timezone));
  const lastStart = timeToMinutes(branch.close_time) - durationMin;
  return nowMin + 10 > lastStart ? addDays(today, 1) : today;
}

function resolveInitial(props: BookingWizardProps) {
  const { branches, catalog, capsters, initial } = props;
  const branch = branches.find((b) => b.slug === initial.branch) ?? null;
  const service = branch
    ? (catalog.find((c) => c.branch_id === branch.id && c.slug === initial.service) ?? null)
    : null;
  let capster: string | null = null;
  if (branch && initial.capster) {
    if (initial.capster === "any") capster = "any";
    else capster = capsters.find((c) => c.branch_id === branch.id && c.slug === initial.capster)?.id ?? null;
  }
  const date = initial.date && /^\d{4}-\d{2}-\d{2}$/.test(initial.date) ? initial.date : null;
  const time = initial.time && /^\d{2}:\d{2}$/.test(initial.time) ? initial.time : null;

  let step: Step = "branch";
  if (branch) step = "service";
  if (branch && service) step = "capster";
  if (branch && service && capster) step = "time";
  if (branch && service && capster && date && time) step = "confirm";

  return {
    branchId: branch?.id ?? null,
    serviceId: service?.service_id ?? null,
    capster,
    date: capster
      ? (date ??
        (branch ? defaultDate(branch, service?.duration_min ?? 30, new Date(props.serverNow).getTime()) : null))
      : date,
    time: capster ? time : null,
    step,
  };
}
