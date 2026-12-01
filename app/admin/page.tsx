import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight } from "lucide-react";
import { getAdminScope, scopeDayRange, scopeToday, type SP } from "@/lib/admin";
import { rupiah } from "@/lib/format";
import { formatTime, tzLabel } from "@/lib/time";
import type { Booking, Capster, QueueCount } from "@/lib/types";
import { AdminFlash, AdminHeader, BranchScopeTabs } from "@/components/admin/ui";
import { RealtimeRefresher } from "@/components/admin/realtime-refresher";
import { LiveStatusBoard } from "@/components/landing/live-status-board";
import { BookingStatusBadge } from "@/components/ui/badge";
import { Card, Skeleton, StatTile } from "@/components/ui/misc";

type SearchParams = Promise<SP>;

export default function AdminHome({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<Skeleton className="h-[40rem]" />}>
      <Overview searchParams={searchParams} />
    </Suspense>
  );
}

async function Overview({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const scope = await getAdminScope(sp);
  const { admin, branchIds, scopeBranches } = scope;
  const today = scopeToday(scopeBranches);
  const { start, end } = scopeDayRange(today, scopeBranches);

  const [bookingsRes, capstersRes, queueRes, pendingMem, pendingHs] = await Promise.all([
    admin
      .from("bookings")
      .select(
        "id, branch_id, booking_code, status, source, customer_name, scheduled_at, price, discount, capster:capsters(name), service:services(name)",
      )
      .in("branch_id", branchIds)
      .gte("scheduled_at", start.toISOString())
      .lt("scheduled_at", end.toISOString())
      .order("scheduled_at"),
    admin.from("capsters").select("*").in("branch_id", branchIds).eq("is_active", true).order("sort_order"),
    admin.rpc("get_branch_queue_count", { p_tenant_id: scope.tenantId }),
    admin
      .from("memberships")
      .select("id", { count: "exact", head: true })
      .in("branch_id", branchIds)
      .eq("status", "pending"),
    admin
      .from("home_service_requests")
      .select("id", { count: "exact", head: true })
      .in("branch_id", branchIds)
      .eq("status", "requested"),
  ]);
  type Row = Pick<
    Booking,
    "id" | "branch_id" | "booking_code" | "status" | "source" | "customer_name" | "scheduled_at" | "price" | "discount"
  > & {
    capster: { name: string } | null;
    service: { name: string } | null;
  };
  const bookings = (bookingsRes.data ?? []) as unknown as Row[];
  const queue = ((queueRes.data ?? []) as QueueCount[]).filter((q) => branchIds.includes(q.branch_id));
  const completed = bookings.filter((b) => b.status === "completed");
  const revenue = completed.reduce((s, b) => s + b.price - b.discount, 0);
  const waiting = queue.reduce((s, q) => s + q.waiting, 0);
  const serving = queue.reduce((s, q) => s + q.in_service, 0);
  const upcoming = bookings.filter((b) => b.status === "confirmed" || b.status === "pending").slice(0, 8);
  const tzOf = (branchId: string) => scopeBranches.find((b) => b.id === branchId)?.timezone ?? "Asia/Jakarta";

  return (
    <div>
      <AdminHeader eyebrow={`Hari ini · ${today}`} title="Ringkasan">
        <RealtimeRefresher
          tables={["bookings", "capsters", "memberships", "home_service_requests"]}
          channel="admin-overview"
          tenantId={scope.tenantId}
        />
      </AdminHeader>
      <AdminFlash sp={sp} />
      {sp.baru === "1" ? (
        <Card className="mb-6 border-emerald-500/40" data-testid="welcome">
          <p className="font-display text-3xl uppercase text-white">Selamat datang! Toko kamu sudah online.</p>
          <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm text-zinc-300">
            <li>
              Cek harga di{" "}
              <Link href="/admin/services" className="text-pole-blue-hi underline underline-offset-4">
                Layanan & harga
              </Link>{" "}
              dan jam buka di{" "}
              <Link href="/admin/branches" className="text-pole-blue-hi underline underline-offset-4">
                Cabang
              </Link>
              .
            </li>
            <li>
              Tambahkan capster di{" "}
              <Link href="/admin/capsters" className="text-pole-blue-hi underline underline-offset-4">
                Capster
              </Link>{" "}
              supaya pelanggan bisa booking.
            </li>
            <li>
              Bagikan alamat website kamu ke pelanggan (tombol <b>Lihat situs</b> di atas).
            </li>
          </ol>
        </Card>
      ) : null}
      <BranchScopeTabs path="/admin" branches={scope.branches} selected={scope.selected} isSuper={scope.isSuper} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        <StatTile label="Booking hari ini" value={bookings.filter((b) => b.status !== "cancelled").length} />
        <StatTile label="Menunggu" value={waiting} tone={waiting ? "amber" : "white"} />
        <StatTile label="Sedang dipotong" value={serving} tone={serving ? "red" : "white"} />
        <StatTile label="Selesai" value={completed.length} tone="green" />
        <StatTile label="Omzet selesai" value={<span className="text-3xl">{rupiah(revenue)}</span>} tone="blue" />
        <StatTile
          label="Perlu tindakan"
          value={(pendingMem.count ?? 0) + (pendingHs.count ?? 0)}
          tone={(pendingMem.count ?? 0) + (pendingHs.count ?? 0) ? "red" : "white"}
          sub={`${pendingMem.count ?? 0} membership · ${pendingHs.count ?? 0} home service`}
        />
      </div>

      <section className="mt-10">
        <h2 className="mb-4 font-display text-4xl uppercase text-white">Status capster</h2>
        <LiveStatusBoard
          branches={scope.scopeBranches}
          capsters={(capstersRes.data ?? []) as Capster[]}
          queue={queue}
          tenantId={scope.tenantId}
        />
      </section>

      <section className="mt-10">
        <div className="mb-4 flex items-center justify-between gap-4">
          <h2 className="font-display text-4xl uppercase text-white">Booking berikutnya</h2>
          <Link
            href="/admin/bookings"
            className="inline-flex items-center gap-1 font-mono text-xs uppercase tracking-[0.18em] text-pole-blue-hi hover:underline"
          >
            Semua booking <ArrowRight className="size-4" />
          </Link>
        </div>
        <Card className="p-0 sm:p-0">
          {upcoming.length === 0 ? (
            <p className="p-6 text-sm text-zinc-500">Tidak ada booking terkonfirmasi tersisa hari ini.</p>
          ) : (
            <ul className="divide-y divide-line">
              {upcoming.map((b) => (
                <li key={b.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                  <div className="flex items-center gap-4">
                    <span className="font-mono text-lg font-semibold text-white">
                      {formatTime(b.scheduled_at, tzOf(b.branch_id))}
                      <span className="ml-1 text-xs text-zinc-500">{tzLabel(tzOf(b.branch_id))}</span>
                    </span>
                    <div>
                      <p className="font-semibold text-white">{b.customer_name}</p>
                      <p className="text-xs text-zinc-500">
                        {b.service?.name} · {b.capster?.name ?? "bebas"} · {b.booking_code}
                      </p>
                    </div>
                  </div>
                  <BookingStatusBadge status={b.status} />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </section>
    </div>
  );
}
