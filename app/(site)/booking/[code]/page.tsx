import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { CalendarPlus, MapPin, MessageCircle, QrCode, ScanLine } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { requestOrigin } from "@/lib/origin";
import { brandParts } from "@/lib/brand";
import { getCurrentTenant } from "@/lib/tenant";
import { cn, minutesLabel, rupiah, waLink } from "@/lib/format";
import { formatDateLong, formatTime, tzLabel } from "@/lib/time";
import type { Booking, BookingStatus } from "@/lib/types";
import { cancelBookingAction } from "@/app/actions/booking";
import { LiveBookingStatus } from "@/components/booking/live-booking-status";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { CapsterAvatar, Display, Eyebrow, FormAlert, Skeleton } from "@/components/ui/misc";
import { SubmitButton } from "@/components/ui/submit-button";

export const metadata: Metadata = { title: "Detail booking" };

type Params = Promise<{ code: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

type BookingDetail = Booking & {
  branch: {
    name: string;
    slug: string;
    address: string;
    city: string;
    timezone: string;
    phone: string | null;
    maps_url: string | null;
  };
  service: { name: string; slug: string };
  capster: {
    name: string;
    slug: string;
    photo_url: string | null;
    status: "available" | "busy" | "break" | "off";
  } | null;
};

export default function BookingDetailPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:py-16">
      <Suspense fallback={<Skeleton className="h-[36rem]" />}>
        <BookingDetailView params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function BookingDetailView({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const { code } = await params;
  const sp = await searchParams;
  const profile = await requireRole(["customer", "capster", "admin"], `/booking/${code}`);
  const supabase = await createClient();
  const { data } = await supabase
    .from("bookings")
    .select(
      "*, branch:branches(name, slug, address, city, timezone, phone, maps_url), service:services(name, slug), capster:capsters(name, slug, photo_url, status)",
    )
    .eq("tenant_id", profile.tenant_id)
    .eq("booking_code", decodeURIComponent(code).toUpperCase())
    .maybeSingle();
  if (!data) notFound();
  const brand = brandParts(await getCurrentTenant()).short;
  const b = data as BookingDetail;
  const tz = b.branch.timezone;
  const isOwner = b.customer_id === profile.id;
  const isStaff = profile.role !== "customer";

  const origin = await requestOrigin();
  const checkinUrl = `${origin}/checkin?t=${b.qr_token}`;
  const qrSvg = await QRCode.toString(checkinUrl, {
    type: "svg",
    margin: 1,
    errorCorrectionLevel: "M",
    color: { dark: "#050505", light: "#ffffff" },
  });

  const { data: queue } = await supabase.rpc("get_queue_position", { p_booking_id: b.id });
  const final: BookingStatus[] = ["completed", "cancelled", "no_show"];
  const canCancel =
    isOwner && (b.status === "confirmed" || b.status === "pending") && new Date(b.scheduled_at) > new Date();
  const total = b.price - b.discount;

  const gcal = new URL("https://calendar.google.com/calendar/render");
  const fmt = (d: string) =>
    new Date(d)
      .toISOString()
      .replace(/[-:]/g, "")
      .replace(/\.\d{3}/, "");
  gcal.searchParams.set("action", "TEMPLATE");
  gcal.searchParams.set("text", `${b.service.name} di ${brand} ${b.branch.name}`);
  gcal.searchParams.set("dates", `${fmt(b.scheduled_at)}/${fmt(b.ends_at)}`);
  gcal.searchParams.set("details", `Kode booking: ${b.booking_code}`);
  gcal.searchParams.set("location", `${b.branch.address}, ${b.branch.city}`);

  return (
    <div className="space-y-8">
      {sp.baru === "1" ? (
        <FormAlert tone="success">
          <b>Booking terkunci!</b> Tunjukkan QR ini ke kasir / capster saat datang untuk check-in & masuk antrian.
        </FormAlert>
      ) : null}
      {sp.voucher === "gagal" ? (
        <FormAlert tone="error">
          Booking tersimpan, tapi voucher gagal dipakai (mungkin sudah terpakai). Harga normal berlaku.
        </FormAlert>
      ) : null}
      {sp.batal === "1" ? (
        <FormAlert tone="info">Booking dibatalkan. Slot sudah dilepas untuk customer lain.</FormAlert>
      ) : null}
      {typeof sp.err === "string" ? <FormAlert tone="error">{sp.err}</FormAlert> : null}

      <div className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <Eyebrow className="text-pole-red-hi">{b.source === "walk_in" ? "Walk-in" : "Booking online"}</Eyebrow>
          <Display as="h1" className="mt-2 text-6xl text-white sm:text-7xl">
            {b.service.name}
          </Display>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <span className="font-mono text-2xl font-semibold tracking-[0.12em] text-white" data-testid="booking-code">
              {b.booking_code}
            </span>
            <CopyButton text={b.booking_code} label="Salin kode" />
          </div>
        </div>
        <LiveBookingStatus
          bookingId={b.id}
          serverNow={new Date().toISOString()}
          initial={{
            status: b.status,
            queue_number: b.queue_number,
            ahead: queue?.ahead ?? 0,
            ahead_same_capster: queue?.ahead_same_capster ?? 0,
            in_service: queue?.in_service ?? 0,
            started_at: b.started_at,
          }}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-[22rem_1fr]">
        {/* QR */}
        <div
          className={cn(
            "rounded-[2rem] border bg-ink-2 p-6",
            final.includes(b.status) ? "border-line opacity-60" : "border-pole-blue glow-blue",
          )}
        >
          <p className="mb-4 flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.2em] text-zinc-400">
            <QrCode className="size-4 text-pole-blue-hi" /> QR check-in
          </p>
          <div
            className="mx-auto aspect-square w-full max-w-[18rem] overflow-hidden rounded-2xl bg-white p-3 [&_svg]:size-full"
            dangerouslySetInnerHTML={{ __html: qrSvg }}
            role="img"
            aria-label={`QR check-in untuk booking ${b.booking_code}`}
          />
          <p className="mt-4 text-center text-xs text-zinc-500">
            Staf scan QR ini (atau ketik kode {b.booking_code}) untuk check-in. Berlaku hanya di hari jadwal.
          </p>
          {isStaff ? (
            <Link href={`/checkin?t=${b.qr_token}`} className={buttonClass("blue", "sm", "mt-4 w-full")}>
              <ScanLine className="size-4" /> Buka halaman check-in
            </Link>
          ) : null}
        </div>

        {/* Detail */}
        <div className="space-y-6">
          <dl className="grid gap-px overflow-hidden rounded-[2rem] border border-line bg-line sm:grid-cols-2">
            <Cell label="Jadwal">
              <p className="font-mono text-3xl font-semibold text-white">
                {formatTime(b.scheduled_at, tz)} <span className="text-base text-zinc-400">{tzLabel(tz)}</span>
              </p>
              <p className="text-sm text-zinc-400">{formatDateLong(b.scheduled_at, tz)}</p>
            </Cell>
            <Cell label="Cabang">
              <p className="font-display text-3xl uppercase leading-none text-white">{b.branch.name}</p>
              <p className="mt-1 flex items-start gap-1.5 text-sm text-zinc-400">
                <MapPin className="mt-0.5 size-4 shrink-0 text-pole-red-hi" /> {b.branch.address}, {b.branch.city}
              </p>
            </Cell>
            <Cell label="Capster">
              {b.capster ? (
                <div className="flex items-center gap-3">
                  <CapsterAvatar
                    name={b.capster.name}
                    photoUrl={b.capster.photo_url}
                    status={b.capster.status}
                    size="sm"
                  />
                  <Link
                    href={`/capsters/${b.capster.slug}`}
                    className="font-display text-3xl uppercase leading-none text-white hover:underline"
                  >
                    {b.capster.name}
                  </Link>
                </div>
              ) : (
                <p className="text-zinc-400">Ditentukan saat datang</p>
              )}
            </Cell>
            <Cell label="Pembayaran (di kasir)">
              <p className="font-display text-4xl leading-none text-white">{rupiah(total)}</p>
              <p className="mt-1 font-mono text-xs text-zinc-500">
                {b.discount > 0 ? `${rupiah(b.price)} − diskon ${rupiah(b.discount)} · ` : ""}
                {minutesLabel(b.duration_min)}
              </p>
            </Cell>
          </dl>

          {b.notes ? (
            <div className="rounded-2xl border border-line bg-ink-2 px-5 py-4 text-sm text-zinc-300">
              <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-zinc-500">Catatan · </span>
              {b.notes}
            </div>
          ) : null}

          {b.status === "completed" ? (
            <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 px-5 py-4">
              <Badge tone="green" glow>
                +{b.points_awarded} poin
              </Badge>
              <span className="text-sm text-emerald-200">
                Selesai {b.completed_at ? formatTime(b.completed_at, tz) : ""} — terima kasih sudah potong di {brand}!
              </span>
            </div>
          ) : null}

          <div className="flex flex-wrap gap-3">
            {!final.includes(b.status) ? (
              <a href={gcal.toString()} target="_blank" rel="noreferrer" className={buttonClass("outline", "md")}>
                <CalendarPlus className="size-4" /> Simpan ke kalender
              </a>
            ) : null}
            {b.branch.maps_url ? (
              <a href={b.branch.maps_url} target="_blank" rel="noreferrer" className={buttonClass("outline", "md")}>
                <MapPin className="size-4" /> Rute ke cabang
              </a>
            ) : null}
            {waLink(b.branch.phone) ? (
              <a
                href={waLink(b.branch.phone, `Halo ${brand} ${b.branch.name}, saya punya booking ${b.booking_code}.`)!}
                target="_blank"
                rel="noreferrer"
                className={buttonClass("outline", "md")}
              >
                <MessageCircle className="size-4" /> Chat cabang
              </a>
            ) : null}
            <Link
              href={`/booking?b=${b.branch.slug}&s=${b.service.slug}${b.capster ? `&c=${b.capster.slug}` : ""}#booking`}
              className={buttonClass("ghost", "md")}
            >
              Booking lagi
            </Link>
          </div>

          {canCancel ? (
            <form action={cancelBookingAction} className="flex flex-wrap items-center gap-3 border-t border-line pt-6">
              <input type="hidden" name="booking_id" value={b.id} />
              <input type="hidden" name="booking_code" value={b.booking_code} />
              <p className="flex-1 text-sm text-zinc-400">Berhalangan? Batalkan supaya slot bisa dipakai orang lain.</p>
              <SubmitButton variant="danger" size="sm" pendingLabel="Membatalkan…">
                Batalkan booking
              </SubmitButton>
            </form>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function Cell({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="bg-ink-2 px-5 py-4">
      <dt className="mb-2 font-mono text-[11px] uppercase tracking-[0.2em] text-zinc-500">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}
