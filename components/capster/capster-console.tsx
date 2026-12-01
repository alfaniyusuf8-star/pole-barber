"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Coffee, House, Navigation, Play, Plus, Power, Radio, Scissors, Square, UserPlus, Zap } from "lucide-react";
import { getBrowserSupabase } from "@/lib/supabase/client";
import { Badge, BookingStatusBadge, CapsterStatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Select } from "@/components/ui/field";
import { CapsterAvatar, FormAlert, StatTile } from "@/components/ui/misc";
import { CAPSTER_STATUS, TONE_GLOW } from "@/lib/constants";
import { cn, minutesLabel, rupiah, stopwatch } from "@/lib/format";
import { dateInTz, dayRangeUtc, formatDateShort, formatTime, timeInTz, tzLabel } from "@/lib/time";
import type { Branch, Capster, CapsterStatus, CatalogItem } from "@/lib/types";
import { HOME_JOB_SELECT, QUEUE_SELECT, type HomeJob, type QueueItem } from "@/lib/queue";

type Toast = { tone: "success" | "error" | "info"; text: string } | null;

const STATUS_ORDER: CapsterStatus[] = ["available", "busy", "break", "off"];
const STATUS_ICON = { available: Zap, busy: Scissors, break: Coffee, off: Power } as const;

export function CapsterConsole({
  capster: initialCapster,
  branch,
  services,
  initialBookings,
  initialHomeJobs,
  serverNow,
}: {
  capster: Capster;
  branch: Branch;
  services: CatalogItem[];
  initialBookings: QueueItem[];
  initialHomeJobs: HomeJob[];
  serverNow: string;
}) {
  const supabase = getBrowserSupabase();
  const [capster, setCapster] = useState(initialCapster);
  const [bookings, setBookings] = useState<QueueItem[]>(initialBookings);
  const [homeJobs, setHomeJobs] = useState<HomeJob[]>(initialHomeJobs);
  const [now, setNow] = useState(() => new Date(serverNow).getTime());
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<Toast>(null);
  const [showAll, setShowAll] = useState(false);
  const [live, setLive] = useState<"connecting" | "live" | "polling">("connecting");
  const toastTimer = useRef<number | undefined>(undefined);

  const notify = useCallback((t: Toast) => {
    setToast(t);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 6000);
  }, []);

  const load = useCallback(async () => {
    const today = dateInTz(new Date(), branch.timezone);
    const { start, end } = dayRangeUtc(today, branch.timezone);
    const [b, h, c] = await Promise.all([
      supabase
        .from("bookings")
        .select(QUEUE_SELECT)
        .eq("branch_id", branch.id)
        .gte("scheduled_at", start.toISOString())
        .lt("scheduled_at", end.toISOString())
        .order("scheduled_at"),
      supabase
        .from("home_service_requests")
        .select(HOME_JOB_SELECT)
        .eq("assigned_capster_id", capster.id)
        .in("status", ["assigned", "on_the_way"])
        .order("scheduled_at"),
      supabase.from("capsters").select("status, status_updated_at").eq("id", capster.id).maybeSingle(),
    ]);
    if (b.data) setBookings(b.data as unknown as QueueItem[]);
    if (h.data) setHomeJobs(h.data as unknown as HomeJob[]);
    if (c.data) setCapster((prev) => ({ ...prev, ...(c.data as Pick<Capster, "status" | "status_updated_at">) }));
  }, [supabase, branch.id, branch.timezone, capster.id]);

  // realtime + polling fallback
  useEffect(() => {
    let timer: number | undefined;
    const debounced = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void load(), 250);
    };
    const channel = supabase
      .channel(`capster-console-${capster.id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "bookings", filter: `branch_id=eq.${branch.id}` },
        debounced,
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "capsters", filter: `id=eq.${capster.id}` },
        debounced,
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "home_service_requests",
          filter: `assigned_capster_id=eq.${capster.id}`,
        },
        debounced,
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") setLive("live");
        else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") setLive("polling");
      });
    const connectTimeout = window.setTimeout(() => setLive((v) => (v === "connecting" ? "polling" : v)), 8000);
    const poll = window.setInterval(() => void load(), 30_000);
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(connectTimeout);
      window.clearInterval(poll);
      void supabase.removeChannel(channel);
    };
  }, [supabase, load, branch.id, capster.id]);

  // jam & stopwatch
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(t);
  }, []);

  async function run(
    id: string,
    fn: () => PromiseLike<{ data: unknown; error: { message: string } | null }>,
    onOk: (data: Record<string, unknown>) => Toast,
  ) {
    setBusyId(id);
    const { data, error } = await fn();
    setBusyId(null);
    if (error) {
      notify({ tone: "error", text: error.message });
    } else {
      notify(onOk((data ?? {}) as Record<string, unknown>));
    }
    await load();
  }

  const mine = (b: QueueItem) => b.capster_id === capster.id;
  const current = bookings.find((b) => b.status === "in_progress" && mine(b)) ?? null;
  const queue = useMemo(() => {
    const active = bookings.filter((b) => ["pending", "confirmed", "checked_in"].includes(b.status));
    const visible = showAll ? active : active.filter((b) => b.capster_id === capster.id || b.capster_id === null);
    return visible.sort((a, b) => {
      const rank = (x: QueueItem) => (x.status === "checked_in" ? 0 : 1);
      if (rank(a) !== rank(b)) return rank(a) - rank(b);
      if (a.status === "checked_in") return (a.queue_number ?? 0) - (b.queue_number ?? 0);
      return new Date(a.scheduled_at).getTime() - new Date(b.scheduled_at).getTime();
    });
  }, [bookings, showAll, capster.id]);
  const othersInProgress = bookings.filter((b) => b.status === "in_progress" && !mine(b));
  const doneToday = bookings
    .filter((b) => b.status === "completed" && mine(b))
    .sort((a, b) => (b.completed_at ?? "").localeCompare(a.completed_at ?? ""));
  const avgSec = doneToday.length
    ? Math.round(
        doneToday.reduce(
          (s, b) =>
            s + (new Date(b.completed_at!).getTime() - new Date(b.started_at ?? b.completed_at!).getTime()) / 1000,
          0,
        ) / doneToday.length,
      )
    : 0;
  const pointsGiven = doneToday.reduce((s, b) => s + b.points_awarded, 0);
  const waitingBranch = bookings.filter((b) => b.status === "checked_in").length;

  const elapsed = current?.started_at ? (now - new Date(current.started_at).getTime()) / 1000 : 0;
  const target = (current?.duration_min ?? 0) * 60;
  const overtime = current ? elapsed > target : false;

  return (
    <div className="space-y-8">
      {/* ---------- header ---------- */}
      <div className="flex flex-wrap items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <CapsterAvatar name={capster.name} photoUrl={capster.photo_url} status={capster.status} size="lg" />
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-zinc-500">
              {branch.name} · {formatDateShort(new Date(now), branch.timezone)}
            </p>
            <h1 className="font-display text-6xl uppercase leading-none text-white">{capster.name}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <CapsterStatusBadge status={capster.status} />
              <Badge tone={live === "live" ? "green" : live === "polling" ? "amber" : "zinc"} dot pulse>
                <Radio className="size-3" />{" "}
                {live === "live" ? "realtime" : live === "polling" ? "polling 30 dtk" : "menghubungkan"}
              </Badge>
            </div>
          </div>
        </div>
        <p className="font-mono text-5xl font-semibold tabular-nums text-white" suppressHydrationWarning>
          {timeInTz(new Date(now), branch.timezone)}
          <span className="ml-2 text-base text-zinc-500">{tzLabel(branch.timezone)}</span>
        </p>
      </div>

      {/* ---------- toggle status ---------- */}
      <div role="radiogroup" aria-label="Status kursi" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {STATUS_ORDER.map((s) => {
          const meta = CAPSTER_STATUS[s];
          const Icon = STATUS_ICON[s];
          const active = capster.status === s;
          return (
            <button
              key={s}
              type="button"
              role="radio"
              aria-checked={active}
              disabled={busyId === "status"}
              onClick={() =>
                run(
                  "status",
                  () => supabase.rpc("set_capster_status", { p_status: s }),
                  () => ({
                    tone: "info",
                    text: `Status kursi: ${meta.label}`,
                  }),
                )
              }
              className={cn(
                "flex items-center gap-3 rounded-2xl border px-4 py-4 text-left transition",
                active
                  ? cn("border-transparent bg-ink-3", TONE_GLOW[meta.tone] || "border-white/50")
                  : "border-line bg-ink-2 hover:border-white/40",
              )}
            >
              <Icon className={cn("size-6", active ? "text-white" : "text-zinc-500")} />
              <span>
                <span className="block font-display text-3xl uppercase leading-none text-white">{meta.label}</span>
                <span className="block text-xs text-zinc-500">{meta.hint}</span>
              </span>
            </button>
          );
        })}
      </div>

      {toast ? (
        <div aria-live="polite">
          <FormAlert tone={toast.tone}>{toast.text}</FormAlert>
        </div>
      ) : null}

      {/* ---------- statistik ---------- */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Selesai hari ini" value={doneToday.length} tone="green" />
        <StatTile label="Rata-rata durasi" value={avgSec ? stopwatch(avgSec) : "—"} tone="blue" />
        <StatTile label="Menunggu di cabang" value={waitingBranch} tone={waitingBranch ? "red" : "white"} />
        <StatTile label="Poin dibagikan" value={pointsGiven} tone="amber" />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.3fr_1fr]">
        <div className="space-y-6">
          {/* ---------- sedang dipotong ---------- */}
          <section
            className={cn(
              "rounded-[2rem] border p-6 sm:p-8",
              current
                ? overtime
                  ? "border-amber-400 bg-amber-500/[0.06] glow-amber"
                  : "border-pole-red bg-pole-red/[0.06] glow-red"
                : "border-dashed border-line",
            )}
            data-testid="current-job"
          >
            <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-zinc-400">Sedang dipotong</p>
            {current ? (
              <div className="mt-3 space-y-5">
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <p className="font-display text-6xl uppercase leading-none text-white">{current.customer_name}</p>
                    <p className="mt-2 text-sm text-zinc-300">
                      {current.service?.name} · {current.source === "walk_in" ? "Walk-in" : "Online"} · #
                      {current.queue_number}
                      {current.customer_id ? " · member (dapat poin)" : " · tanpa akun"}
                    </p>
                    {current.notes ? <p className="mt-1 text-sm text-amber-300">“{current.notes}”</p> : null}
                  </div>
                  <div className="text-right">
                    <p
                      className={cn(
                        "font-mono text-7xl font-semibold tabular-nums leading-none",
                        overtime ? "text-amber-300" : "text-white",
                      )}
                      data-testid="stopwatch"
                      suppressHydrationWarning
                    >
                      {stopwatch(elapsed)}
                    </p>
                    <p className="mt-1 font-mono text-xs uppercase tracking-[0.18em] text-zinc-500">
                      target {minutesLabel(current.duration_min)}
                    </p>
                  </div>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-white/10">
                  <div
                    className={cn("h-full rounded-full transition-[width]", overtime ? "bg-amber-400" : "bg-pole-red")}
                    style={{ width: `${Math.min(100, (elapsed / Math.max(1, target)) * 100)}%` }}
                  />
                </div>
                <Button
                  variant="success"
                  size="lg"
                  className="w-full"
                  disabled={busyId === current.id}
                  onClick={() =>
                    run(
                      current.id,
                      () => supabase.rpc("finish_booking", { p_booking_id: current.id }),
                      (d) => {
                        const pts = Number(d.points_awarded ?? 0);
                        const stamp = d.stamp as { count: number; goal: number; voucher: boolean } | null;
                        const rewards = [
                          pts > 0 ? `+${pts} poin` : null,
                          stamp
                            ? stamp.voucher
                              ? "kartu stamp penuh, voucher hadiah terbit"
                              : `+1 stamp (${stamp.count}/${stamp.goal})`
                            : null,
                        ].filter(Boolean);
                        return {
                          tone: "success",
                          text: `Selesai dalam ${stopwatch(Number(d.duration_seconds ?? 0))}. ${
                            rewards.length
                              ? `${rewards.join(" · ")} untuk ${current.customer_name}.`
                              : current.customer_id
                                ? "Tidak ada poin/stamp untuk layanan ini."
                                : "Customer tanpa akun — tidak ada poin/stamp."
                          }`,
                        };
                      },
                    )
                  }
                >
                  <Square className="size-5" /> Selesai
                </Button>
              </div>
            ) : (
              <p className="mt-3 text-zinc-500">
                Kursi kosong. Tekan <b className="text-white">Mulai</b> di antrian untuk menjalankan stopwatch.
              </p>
            )}
          </section>

          {/* ---------- antrian ---------- */}
          <section>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-5xl uppercase leading-none text-white">Antrian</h2>
              <Checkbox
                label="Tampilkan semua capster"
                checked={showAll}
                onChange={(e) => setShowAll(e.target.checked)}
              />
            </div>
            {othersInProgress.length > 0 ? (
              <p className="mb-3 font-mono text-[11px] uppercase tracking-[0.16em] text-zinc-500">
                Capster lain sedang memotong:{" "}
                {othersInProgress.map((b) => `${b.capster?.name ?? "?"} (${b.customer_name})`).join(" · ")}
              </p>
            ) : null}
            {queue.length === 0 ? (
              <p className="rounded-3xl border border-dashed border-line px-6 py-10 text-center text-zinc-500">
                Belum ada antrian. Customer datang langsung? Tambahkan lewat form Walk-in.
              </p>
            ) : (
              <ul className="space-y-3" data-testid="queue-list">
                {queue.map((b) => {
                  const isMine = b.capster_id === capster.id || b.capster_id === null;
                  const canStart = isMine && !current;
                  const late =
                    b.source === "online" &&
                    b.status !== "checked_in" &&
                    new Date(b.scheduled_at).getTime() < now - 10 * 60_000;
                  return (
                    <li
                      key={b.id}
                      className={cn(
                        "flex flex-wrap items-center gap-4 rounded-3xl border bg-ink-2 p-4",
                        b.status === "checked_in" ? "border-amber-500/50" : "border-line",
                      )}
                      data-queue-item={b.booking_code}
                    >
                      <div className="grid w-16 place-items-center">
                        {b.status === "checked_in" && b.queue_number ? (
                          <span className="font-display text-4xl leading-none text-amber-300">#{b.queue_number}</span>
                        ) : (
                          <span className="font-mono text-lg font-semibold text-white">
                            {formatTime(b.scheduled_at, branch.timezone)}
                          </span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-lg font-semibold text-white">{b.customer_name}</p>
                        <p className="truncate text-sm text-zinc-400">
                          {b.service?.name} · {minutesLabel(b.duration_min)} · {rupiah(b.price - b.discount)}
                          {b.capster_id === null
                            ? " · belum ada capster"
                            : b.capster_id !== capster.id
                              ? ` · ${b.capster?.name}`
                              : ""}
                        </p>
                        <div className="mt-2 flex flex-wrap gap-2">
                          <Badge tone={b.source === "walk_in" ? "amber" : "blue"}>
                            {b.source === "walk_in" ? "Walk-in" : "Online"}
                          </Badge>
                          <BookingStatusBadge status={b.status} />
                          {late ? <Badge tone="red">Telat</Badge> : null}
                          {b.notes ? <Badge tone="zinc">Ada catatan</Badge> : null}
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {b.source === "online" && b.status !== "checked_in" && isMine ? (
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={busyId === b.id}
                            onClick={() =>
                              run(
                                b.id,
                                () => supabase.rpc("checkin_booking", { p_ref: b.booking_code }),
                                (d) => ({
                                  tone: "success",
                                  text: `${b.customer_name} check-in · antrian #${String(d.queue_number ?? "")}`,
                                }),
                              )
                            }
                          >
                            Check-in
                          </Button>
                        ) : null}
                        {isMine ? (
                          <Button
                            variant="primary"
                            size="md"
                            disabled={!canStart || busyId === b.id}
                            title={current ? "Selesaikan customer yang sedang dipotong dulu" : undefined}
                            onClick={() =>
                              run(
                                b.id,
                                () => supabase.rpc("start_booking", { p_booking_id: b.id }),
                                () => ({
                                  tone: "info",
                                  text: `Stopwatch jalan untuk ${b.customer_name}.`,
                                }),
                              )
                            }
                          >
                            <Play className="size-4" /> Mulai
                          </Button>
                        ) : null}
                        {isMine && b.status !== "pending" ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={busyId === b.id}
                            onClick={() => {
                              if (!window.confirm(`Tandai ${b.customer_name} tidak datang?`)) return;
                              void run(
                                b.id,
                                () => supabase.rpc("mark_no_show", { p_booking_id: b.id }),
                                () => ({
                                  tone: "info",
                                  text: `${b.customer_name} ditandai tidak datang.`,
                                }),
                              );
                            }}
                          >
                            No-show
                          </Button>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>

        <div className="space-y-6">
          <WalkInForm
            services={services}
            busy={busyId === "walkin"}
            onSubmit={(input) =>
              run(
                "walkin",
                async () => {
                  const res = await supabase.rpc("add_walk_in", {
                    p_service_id: input.serviceId,
                    p_customer_name: input.name,
                    p_customer_phone: input.phone || null,
                    p_capster_id: input.assignToMe ? capster.id : null,
                    p_branch_id: branch.id,
                  });
                  const d = (res.data ?? {}) as Record<string, unknown>;
                  if (res.error || !input.useVoucher || !d.linked_customer) return res;
                  const v = await supabase.rpc("redeem_voucher", { p_booking_id: d.id as string });
                  return {
                    data: { ...d, voucher: v.error ? `voucher: ${v.error.message}` : `voucher dipakai, total Rp0` },
                    error: null,
                  };
                },
                (d) => ({
                  tone: "success",
                  text: `Walk-in masuk antrian #${String(d.queue_number ?? "")}${d.linked_customer ? " · tertaut ke akun" : ""}${d.voucher ? ` · ${String(d.voucher)}` : ""}.`,
                }),
              )
            }
          />

          {homeJobs.length > 0 ? (
            <section className="rounded-[2rem] border border-pole-blue/60 bg-ink-2 p-6 glow-blue">
              <h2 className="flex items-center gap-2 font-display text-4xl uppercase leading-none text-white">
                <House className="size-6 text-pole-blue-hi" /> Home service
              </h2>
              <ul className="mt-4 space-y-4">
                {homeJobs.map((j) => (
                  <li key={j.id} className="rounded-2xl border border-line bg-ink-3 p-4">
                    <p className="font-mono text-xs text-zinc-500">{j.request_code}</p>
                    <p className="text-lg font-semibold text-white">
                      {j.contact_name} · {j.service?.name} × {j.people_count}
                    </p>
                    <p className="font-mono text-sm text-zinc-300">
                      {formatDateShort(j.scheduled_at ?? j.preferred_at, branch.timezone)}{" "}
                      {formatTime(j.scheduled_at ?? j.preferred_at, branch.timezone)}
                    </p>
                    <p className="mt-1 text-sm text-zinc-400">
                      {j.address}
                      {j.address_note ? ` (${j.address_note})` : ""} · {j.contact_phone}
                    </p>
                    <div className="mt-3 flex gap-2">
                      {j.status === "assigned" ? (
                        <Button
                          size="sm"
                          variant="blue"
                          disabled={busyId === j.id}
                          onClick={() =>
                            run(
                              j.id,
                              () => supabase.rpc("update_home_service", { p_id: j.id, p_action: "on_the_way" }),
                              () => ({
                                tone: "info",
                                text: "Status: OTW ke lokasi customer.",
                              }),
                            )
                          }
                        >
                          <Navigation className="size-4" /> OTW
                        </Button>
                      ) : null}
                      <Button
                        size="sm"
                        variant="success"
                        disabled={busyId === j.id}
                        onClick={() =>
                          run(
                            j.id,
                            () => supabase.rpc("update_home_service", { p_id: j.id, p_action: "complete" }),
                            (d) => ({
                              tone: "success",
                              text: `Home service selesai · +${String(d.points_awarded ?? 0)} poin untuk customer.`,
                            }),
                          )
                        }
                      >
                        Selesai
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <section className="rounded-[2rem] border border-line bg-ink-2 p-6">
            <h2 className="font-display text-4xl uppercase leading-none text-white">Selesai hari ini</h2>
            {doneToday.length === 0 ? (
              <p className="mt-3 text-sm text-zinc-500">Belum ada.</p>
            ) : (
              <ul className="mt-4 divide-y divide-line" data-testid="done-list">
                {doneToday.map((b) => (
                  <li key={b.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-white">{b.customer_name}</p>
                      <p className="truncate text-xs text-zinc-500">
                        {b.service?.name} · {formatTime(b.completed_at!, branch.timezone)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-mono text-sm text-white">
                        {stopwatch(
                          (new Date(b.completed_at!).getTime() - new Date(b.started_at ?? b.completed_at!).getTime()) /
                            1000,
                        )}
                      </p>
                      {b.points_awarded > 0 ? (
                        <p className="font-mono text-xs text-emerald-400">+{b.points_awarded} poin</p>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

function WalkInForm({
  services,
  busy,
  onSubmit,
}: {
  services: CatalogItem[];
  busy: boolean;
  onSubmit: (input: {
    name: string;
    phone: string;
    serviceId: string;
    assignToMe: boolean;
    useVoucher: boolean;
  }) => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [serviceId, setServiceId] = useState(services[0]?.service_id ?? "");
  const [assignToMe, setAssignToMe] = useState(true);
  const [useVoucher, setUseVoucher] = useState(false);
  return (
    <form
      className="space-y-4 rounded-[2rem] border border-amber-500/50 bg-ink-2 p-6 glow-amber"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!serviceId || (name.trim().length < 2 && !phone.trim())) return;
        await onSubmit({ name: name.trim(), phone: phone.trim(), serviceId, assignToMe, useVoucher });
        setName("");
        setPhone("");
        setUseVoucher(false);
      }}
    >
      <h2 className="flex items-center gap-2 font-display text-4xl uppercase leading-none text-white">
        <UserPlus className="size-6 text-amber-400" /> Walk-in
      </h2>
      <p className="text-sm text-zinc-400">
        Customer datang langsung? Masukkan ke antrian — diproses sama seperti booking online.
      </p>
      <Field label="Nama customer" htmlFor="wi-name">
        <Input id="wi-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Mis. Budi" />
      </Field>
      <Field label="No. HP" htmlFor="wi-phone" hint="opsional · poin/stamp otomatis jika terdaftar">
        <Input id="wi-phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0812…" />
      </Field>
      <Field label="Layanan" htmlFor="wi-service">
        <Select id="wi-service" value={serviceId} onChange={(e) => setServiceId(e.target.value)}>
          {services.map((s) => (
            <option key={s.service_id} value={s.service_id}>
              {s.name} — {rupiah(s.price)} · {minutesLabel(s.duration_min)}
            </option>
          ))}
        </Select>
      </Field>
      <Checkbox label="Langsung ke antrianku" checked={assignToMe} onChange={(e) => setAssignToMe(e.target.checked)} />
      <Checkbox
        label="Pakai voucher stamp pelanggan (butuh No. HP terdaftar)"
        checked={useVoucher}
        onChange={(e) => setUseVoucher(e.target.checked)}
      />
      <Button
        type="submit"
        variant="primary"
        className="w-full"
        disabled={busy || (name.trim().length < 2 && !phone.trim())}
      >
        <Plus className="size-4" /> Masukkan antrian
      </Button>
    </form>
  );
}
