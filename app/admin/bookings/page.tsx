import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getAdminScope, scopeDayRange, scopeToday, spStr, type SP } from "@/lib/admin";
import { BOOKING_STATUS } from "@/lib/constants";
import { minutesLabel, rupiah } from "@/lib/format";
import { formatTime, tzLabel } from "@/lib/time";
import type { BookingStatus, CatalogItem, Capster } from "@/lib/types";
import { QUEUE_SELECT, type QueueItem } from "@/lib/queue";
import { adminAddWalkIn, adminBookingOp } from "@/app/actions/admin";
import { AdminFlash, AdminHeader, BackInput, BranchScopeTabs } from "@/components/admin/ui";
import { RealtimeRefresher } from "@/components/admin/realtime-refresher";
import { Badge, BookingStatusBadge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { Card, EmptyState, Skeleton } from "@/components/ui/misc";
import { SubmitButton } from "@/components/ui/submit-button";

export const metadata: Metadata = { title: "Booking & antrian" };

type SearchParams = Promise<SP>;

export default function AdminBookingsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<Skeleton className="h-[40rem]" />}>
      <BookingsView searchParams={searchParams} />
    </Suspense>
  );
}

type Row = QueueItem & { branch_id: string };

async function BookingsView({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const scope = await getAdminScope(sp);
  const { admin, branchIds, scopeBranches } = scope;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(spStr(sp, "date") ?? "") ? spStr(sp, "date")! : scopeToday(scopeBranches);
  const status = spStr(sp, "status") as BookingStatus | undefined;
  const { start, end } = scopeDayRange(date, scopeBranches);

  let query = admin
    .from("bookings")
    .select(`${QUEUE_SELECT}, branch_id`)
    .in("branch_id", branchIds)
    .gte("scheduled_at", start.toISOString())
    .lt("scheduled_at", end.toISOString())
    .order("scheduled_at");
  if (status && status in BOOKING_STATUS) query = query.eq("status", status);
  const single = scope.selected ?? (scope.isSuper ? null : (scope.branches[0] ?? null));
  const [{ data }, catalogRes, capstersRes] = await Promise.all([
    query,
    single
      ? admin.from("branch_service_catalog").select("*").eq("branch_id", single.id).order("sort_order")
      : Promise.resolve({ data: [] as CatalogItem[] }),
    single
      ? admin.from("capsters").select("id, name").eq("branch_id", single.id).eq("is_active", true).order("sort_order")
      : Promise.resolve({ data: [] as Pick<Capster, "id" | "name">[] }),
  ]);
  const rows = (data ?? []) as unknown as Row[];
  const tzOf = (id: string) => scopeBranches.find((b) => b.id === id)?.timezone ?? "Asia/Jakarta";
  const branchName = (id: string) => scopeBranches.find((b) => b.id === id)?.name ?? "";

  const params = new URLSearchParams();
  if (scope.selected) params.set("branch", scope.selected.slug);
  if (spStr(sp, "date")) params.set("date", date);
  if (status) params.set("status", status);
  const back = `/admin/bookings${params.toString() ? `?${params}` : ""}`;

  const counts = rows.reduce<Record<string, number>>(
    (acc, r) => ({ ...acc, [r.status]: (acc[r.status] ?? 0) + 1 }),
    {},
  );

  return (
    <div>
      <AdminHeader eyebrow="Operasional" title="Booking & antrian">
        <RealtimeRefresher tables={["bookings"]} channel="admin-bookings" tenantId={scope.tenantId} />
      </AdminHeader>
      <AdminFlash sp={sp} />
      <BranchScopeTabs
        path="/admin/bookings"
        branches={scope.branches}
        selected={scope.selected}
        isSuper={scope.isSuper}
        extra={{ date: spStr(sp, "date"), status }}
      />

      <div className="grid gap-6 xl:grid-cols-[1fr_22rem]">
        <div className="space-y-4">
          <form className="flex flex-wrap items-end gap-3" action="/admin/bookings">
            {scope.selected ? <input type="hidden" name="branch" value={scope.selected.slug} /> : null}
            <Field label="Tanggal" htmlFor="f-date">
              <Input id="f-date" type="date" name="date" defaultValue={date} className="w-44" />
            </Field>
            <Field label="Status" htmlFor="f-status">
              <Select id="f-status" name="status" defaultValue={status ?? ""} className="w-52">
                <option value="">Semua status</option>
                {Object.entries(BOOKING_STATUS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </Select>
            </Field>
            <button type="submit" className={buttonClass("outline", "md")}>
              Terapkan
            </button>
          </form>
          <div className="flex flex-wrap gap-2">
            {Object.entries(counts).map(([k, n]) => (
              <Badge key={k} tone={BOOKING_STATUS[k as BookingStatus].tone}>
                {BOOKING_STATUS[k as BookingStatus].label}: {n}
              </Badge>
            ))}
          </div>

          {rows.length === 0 ? (
            <EmptyState title="Kosong">Tidak ada booking di tanggal {date}.</EmptyState>
          ) : (
            <ul className="space-y-3" data-testid="admin-bookings">
              {rows.map((b) => {
                const tz = tzOf(b.branch_id);
                return (
                  <li key={b.id} className="rounded-3xl border border-line bg-ink-2 p-4" data-booking={b.booking_code}>
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="flex items-start gap-4">
                        <div className="w-20 text-center">
                          <p className="font-mono text-xl font-semibold text-white">{formatTime(b.scheduled_at, tz)}</p>
                          <p className="font-mono text-[10px] text-zinc-500">{tzLabel(tz)}</p>
                          {b.queue_number ? (
                            <p className="mt-1 font-display text-2xl leading-none text-amber-300">#{b.queue_number}</p>
                          ) : null}
                        </div>
                        <div>
                          <p className="text-lg font-semibold text-white">
                            {b.customer_name}{" "}
                            <span className="font-mono text-xs font-normal text-zinc-500">{b.booking_code}</span>
                          </p>
                          <p className="text-sm text-zinc-400">
                            {b.service?.name} · {minutesLabel(b.duration_min)} · {b.capster?.name ?? "capster bebas"} ·{" "}
                            {rupiah(b.price - b.discount)}
                            {!scope.selected && scope.isSuper ? ` · ${branchName(b.branch_id)}` : ""}
                          </p>
                          {b.customer_phone ? (
                            <p className="font-mono text-xs text-zinc-500">{b.customer_phone}</p>
                          ) : null}
                          {b.notes ? <p className="mt-1 text-sm text-amber-300">“{b.notes}”</p> : null}
                          <div className="mt-2 flex flex-wrap gap-2">
                            <Badge tone={b.source === "walk_in" ? "amber" : "blue"}>
                              {b.source === "walk_in" ? "Walk-in" : "Online"}
                            </Badge>
                            <BookingStatusBadge status={b.status} />
                            {b.points_awarded > 0 ? <Badge tone="green">+{b.points_awarded} poin</Badge> : null}
                          </div>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {(b.status === "confirmed" || b.status === "pending") && b.source === "online" ? (
                          <OpButton op="checkin" b={b} back={back} label="Check-in" variant="blue" />
                        ) : null}
                        {["confirmed", "pending", "checked_in"].includes(b.status) ? (
                          <OpButton op="start" b={b} back={back} label="Mulai" variant="primary" />
                        ) : null}
                        {["confirmed", "pending", "checked_in", "in_progress"].includes(b.status) ? (
                          <OpButton op="finish" b={b} back={back} label="Selesai" variant="success" />
                        ) : null}
                        {["confirmed", "pending", "checked_in"].includes(b.status) ? (
                          <OpButton op="no_show" b={b} back={back} label="No-show" variant="ghost" />
                        ) : null}
                        {["confirmed", "pending", "checked_in", "in_progress"].includes(b.status) ? (
                          <OpButton op="cancel" b={b} back={back} label="Batal" variant="danger" />
                        ) : null}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <aside className="space-y-4">
          <Card className="border-amber-500/50 glow-amber">
            <p className="font-display text-3xl uppercase leading-none text-white">Walk-in</p>
            {single ? (
              <form action={adminAddWalkIn} className="mt-4 space-y-3">
                <BackInput value={back} />
                <input type="hidden" name="branch_id" value={single.id} />
                <Field label="Nama" htmlFor="aw-name">
                  <Input id="aw-name" name="name" required minLength={2} />
                </Field>
                <Field label="No. HP" htmlFor="aw-phone" hint="opsional">
                  <Input id="aw-phone" name="phone" type="tel" />
                </Field>
                <Field label="Layanan" htmlFor="aw-service">
                  <Select id="aw-service" name="service_id">
                    {((catalogRes.data ?? []) as CatalogItem[]).map((s) => (
                      <option key={s.service_id} value={s.service_id}>
                        {s.name} — {rupiah(s.price)}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Capster" htmlFor="aw-capster">
                  <Select id="aw-capster" name="capster_id">
                    <option value="">Belum ditentukan</option>
                    {((capstersRes.data ?? []) as Pick<Capster, "id" | "name">[]).map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </Select>
                </Field>
                <SubmitButton className="w-full" pendingLabel="Menambah…">
                  Masukkan antrian
                </SubmitButton>
              </form>
            ) : (
              <p className="mt-3 text-sm text-zinc-400">Pilih satu cabang di atas untuk menambah walk-in.</p>
            )}
          </Card>
          <Card>
            <p className="font-display text-3xl uppercase leading-none text-white">Check-in cepat</p>
            <p className="mt-2 text-sm text-zinc-400">Scan QR customer atau ketik kode booking.</p>
            <Link href="/checkin" className={buttonClass("blue", "md", "mt-4 w-full")}>
              Buka check-in
            </Link>
          </Card>
        </aside>
      </div>
    </div>
  );
}

function OpButton({
  op,
  b,
  back,
  label,
  variant,
}: {
  op: string;
  b: Row;
  back: string;
  label: string;
  variant: "primary" | "blue" | "success" | "ghost" | "danger";
}) {
  return (
    <form action={adminBookingOp}>
      <BackInput value={back} />
      <input type="hidden" name="op" value={op} />
      <input type="hidden" name="booking_id" value={b.id} />
      <input type="hidden" name="booking_code" value={b.booking_code} />
      <SubmitButton variant={variant} size="sm" pendingLabel="…">
        {label}
      </SubmitButton>
    </form>
  );
}
