import type { Metadata } from "next";
import { Suspense } from "react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { minutesLabel, rupiah } from "@/lib/format";
import { formatDateLong, formatTime, tzLabel } from "@/lib/time";
import type { Booking } from "@/lib/types";
import { CheckinButton, CheckinLookup, CheckinSuccess } from "@/components/staff/checkin-panel";
import { BookingStatusBadge } from "@/components/ui/badge";
import { Card, Display, Eyebrow, FormAlert, Skeleton } from "@/components/ui/misc";

export const metadata: Metadata = { title: "Check-in booking" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function CheckinPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
      <Eyebrow className="text-emerald-400">Staf · check-in</Eyebrow>
      <Display as="h1" className="mb-8 mt-2 text-7xl text-white">
        Check-in
      </Display>
      <Suspense fallback={<Skeleton className="h-80" />}>
        <CheckinView searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

type Row = Booking & {
  branch: { name: string; timezone: string };
  service: { name: string };
  capster: { name: string } | null;
};

async function CheckinView({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const raw = typeof sp.t === "string" ? sp.t.trim() : "";
  const ref = /^[A-Za-z0-9-]{6,64}$/.test(raw) ? raw : "";
  const staff = await requireRole(["admin", "capster"], ref ? `/checkin?t=${encodeURIComponent(ref)}` : "/checkin");

  let booking: Row | null = null;
  if (ref) {
    const supabase = await createClient();
    const select = "*, branch:branches(name, timezone), service:services(name), capster:capsters(name)";
    const byToken = await supabase
      .from("bookings")
      .select(select)
      .eq("tenant_id", staff.tenant_id)
      .eq("qr_token", ref)
      .maybeSingle();
    booking = (byToken.data as Row | null) ?? null;
    if (!booking) {
      const byCode = await supabase
        .from("bookings")
        .select(select)
        .eq("tenant_id", staff.tenant_id)
        .eq("booking_code", ref.toUpperCase())
        .maybeSingle();
      booking = (byCode.data as Row | null) ?? null;
    }
  }

  return (
    <div className="space-y-8">
      {ref && !booking ? (
        <FormAlert tone="error">
          Booking <b className="font-mono">{ref.slice(0, 16)}</b> tidak ditemukan, atau bukan milik cabangmu.
        </FormAlert>
      ) : null}

      {booking ? (
        <Card className="space-y-5 border-pole-blue glow-blue">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="font-mono text-lg font-semibold tracking-[0.14em] text-zinc-400">{booking.booking_code}</p>
              <p className="font-display text-6xl uppercase leading-none text-white">{booking.customer_name}</p>
            </div>
            <BookingStatusBadge status={booking.status} />
          </div>
          <dl className="grid gap-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="font-mono text-[11px] uppercase tracking-[0.2em] text-zinc-500">Jadwal</dt>
              <dd className="font-mono text-2xl text-white">
                {formatTime(booking.scheduled_at, booking.branch.timezone)} {tzLabel(booking.branch.timezone)}
              </dd>
              <dd className="text-zinc-400">{formatDateLong(booking.scheduled_at, booking.branch.timezone)}</dd>
            </div>
            <div>
              <dt className="font-mono text-[11px] uppercase tracking-[0.2em] text-zinc-500">Layanan</dt>
              <dd className="font-display text-3xl uppercase leading-none text-white">{booking.service.name}</dd>
              <dd className="text-zinc-400">
                {minutesLabel(booking.duration_min)} · {booking.capster?.name ?? "Capster bebas"} ·{" "}
                {booking.branch.name}
              </dd>
            </div>
            <div>
              <dt className="font-mono text-[11px] uppercase tracking-[0.2em] text-zinc-500">Bayar di kasir</dt>
              <dd className="font-display text-4xl leading-none text-white">
                {rupiah(booking.price - booking.discount)}
              </dd>
            </div>
            {booking.notes ? (
              <div>
                <dt className="font-mono text-[11px] uppercase tracking-[0.2em] text-zinc-500">Catatan</dt>
                <dd className="text-zinc-300">{booking.notes}</dd>
              </div>
            ) : null}
          </dl>
          {booking.status === "confirmed" || booking.status === "pending" ? (
            <CheckinButton token={booking.qr_token} />
          ) : booking.status === "checked_in" || booking.status === "in_progress" ? (
            <CheckinSuccess
              queue={booking.queue_number}
              name={booking.customer_name}
              code={booking.booking_code}
              already
            />
          ) : (
            <FormAlert tone="info">Booking ini berstatus final dan tidak bisa check-in.</FormAlert>
          )}
        </Card>
      ) : null}

      <Card>
        <p className="mb-4 font-display text-3xl uppercase leading-none text-white">Cari booking lain</p>
        <CheckinLookup />
      </Card>
    </div>
  );
}
