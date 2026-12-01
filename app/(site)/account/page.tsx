import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight, House } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getTiers } from "@/lib/data/public";
import { requestOrigin } from "@/lib/origin";
import { rupiah } from "@/lib/format";
import { formatDateShort, formatTime, serverNowMs, tzLabel } from "@/lib/time";
import type { Booking, HomeServiceRequest, Loyalty, MyStamps } from "@/lib/types";
import { cancelHomeServiceAction } from "@/app/actions/customer";
import { LoyaltyCard } from "@/components/account/loyalty-card";
import { StampCard } from "@/components/account/stamp-card";
import { getCurrentTenant } from "@/lib/tenant";
import { ProfileForm } from "@/components/account/profile-form";
import { ChangePasswordForm } from "@/components/account/change-password-form";
import { Badge, BookingStatusBadge, HomeServiceStatusBadge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, Display, EmptyState, Eyebrow, FormAlert, Skeleton } from "@/components/ui/misc";
import { SubmitButton } from "@/components/ui/submit-button";

export const metadata: Metadata = { title: "Akun saya" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

type BookingRow = Booking & {
  branch: { name: string; timezone: string };
  service: { name: string };
  capster: { name: string } | null;
};
type HsRow = HomeServiceRequest & {
  branch: { name: string; timezone: string };
  service: { name: string };
  capster: { name: string; phone?: string | null } | null;
};
type PointRow = { id: string; delta: number; reason: string; note: string | null; created_at: string };

const REASON_LABEL: Record<string, string> = {
  booking: "Potong",
  home_service: "Home service",
  referral_referrer: "Bonus referral",
  referral_referee: "Bonus member baru",
  redeem: "Tukar poin",
  adjustment: "Penyesuaian",
};

export default function AccountPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:py-20">
      <Suspense fallback={<Skeleton className="h-[40rem]" />}>
        <AccountView searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function AccountView({ searchParams }: { searchParams: SearchParams }) {
  const profile = await requireRole(["customer", "capster", "admin"], "/account");
  const sp = await searchParams;
  const supabase = await createClient();
  const [loyaltyRes, bookingsRes, hsRes, pointsRes, tiers, origin, tenant, stampsRes] = await Promise.all([
    supabase.rpc("get_my_loyalty", { p_tenant_id: profile.tenant_id }),
    supabase
      .from("bookings")
      .select("*, branch:branches(name, timezone), service:services(name), capster:capsters(name)")
      .eq("tenant_id", profile.tenant_id)
      .eq("customer_id", profile.id)
      .order("scheduled_at", { ascending: false })
      .limit(30),
    supabase
      .from("home_service_requests")
      .select("*, branch:branches(name, timezone), service:services(name), capster:capsters(name)")
      .eq("tenant_id", profile.tenant_id)
      .eq("customer_id", profile.id)
      .order("created_at", { ascending: false })
      .limit(10),
    supabase
      .from("point_transactions")
      .select("id, delta, reason, note, created_at")
      .eq("tenant_id", profile.tenant_id)
      .eq("profile_id", profile.id)
      .order("created_at", { ascending: false })
      .limit(10),
    getTiers(),
    requestOrigin(),
    getCurrentTenant(),
    supabase.rpc("get_my_stamps", { p_tenant_id: profile.tenant_id }),
  ]);
  const stamps = stampsRes.data as MyStamps | null;
  const loyalty = loyaltyRes.data as Loyalty | null;
  const bookings = (bookingsRes.data ?? []) as BookingRow[];
  const homeRequests = (hsRes.data ?? []) as HsRow[];
  const points = (pointsRes.data ?? []) as PointRow[];
  const now = serverNowMs();
  const upcoming = bookings
    .filter(
      (b) =>
        ["pending", "confirmed", "checked_in", "in_progress"].includes(b.status) &&
        new Date(b.ends_at).getTime() > now - 6 * 3600_000,
    )
    .reverse();
  const history = bookings.filter((b) => !upcoming.includes(b)).slice(0, 10);

  return (
    <div className="space-y-12">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <Eyebrow className="text-pole-red-hi">Akun saya</Eyebrow>
          <Display as="h1" className="mt-2 text-[clamp(3.5rem,8vw,7rem)] text-white">
            Halo, {profile.full_name.split(" ")[0] || "kamu"}.
          </Display>
        </div>
        <ButtonLink href="/#booking" size="lg">
          Booking baru
        </ButtonLink>
      </div>

      {typeof sp.hs === "string" ? (
        <FormAlert tone="success">
          Request home service <b className="font-mono">{sp.hs}</b> terkirim. Admin cabang akan mengonfirmasi jadwal &
          capster.
        </FormAlert>
      ) : null}

      {stamps?.enabled ? <StampCard stamps={stamps} /> : null}

      {loyalty && tenant.loyalty_points_enabled ? (
        <LoyaltyCard loyalty={loyalty} tiers={tiers} referralLink={`${origin}/register?ref=${loyalty.referral_code}`} />
      ) : null}

      <section>
        <Display as="h2" className="mb-5 text-5xl text-white">
          Booking aktif
        </Display>
        {upcoming.length === 0 ? (
          <EmptyState title="Belum ada jadwal">
            <Link href="/#booking" className="text-pole-blue-hi underline">
              Kunci kursi sekarang
            </Link>
          </EmptyState>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {upcoming.map((b) => (
              <Link
                key={b.id}
                href={`/booking/${b.booking_code}`}
                className="group rounded-3xl border border-pole-red/60 bg-ink-2 p-5 transition glow-red hover:bg-ink-3"
                data-testid="upcoming-booking"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-mono text-sm font-semibold tracking-[0.12em] text-zinc-400">{b.booking_code}</p>
                    <p className="font-display text-4xl uppercase leading-none text-white">{b.service.name}</p>
                  </div>
                  <BookingStatusBadge status={b.status} />
                </div>
                <p className="mt-4 font-mono text-2xl text-white">
                  {formatTime(b.scheduled_at, b.branch.timezone)}{" "}
                  <span className="text-sm text-zinc-400">
                    {tzLabel(b.branch.timezone)} · {formatDateShort(b.scheduled_at, b.branch.timezone)}
                  </span>
                </p>
                <p className="mt-1 text-sm text-zinc-400">
                  {b.branch.name} · {b.capster?.name ?? "Capster dipilihkan"} · {rupiah(b.price - b.discount)}
                </p>
                <span className="mt-3 inline-flex items-center gap-1 font-mono text-[11px] uppercase tracking-[0.18em] text-pole-red-hi">
                  QR & detail <ArrowRight className="size-3.5 transition group-hover:translate-x-1" />
                </span>
              </Link>
            ))}
          </div>
        )}
      </section>

      <section id="home-service" className="scroll-mt-24">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
          <Display as="h2" className="text-5xl text-white">
            Home service
          </Display>
          <ButtonLink href="/home-service" variant="blue" size="sm">
            <House className="size-4" /> Request baru
          </ButtonLink>
        </div>
        {homeRequests.length === 0 ? (
          <p className="text-sm text-zinc-500">Belum ada request home service.</p>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {homeRequests.map((r) => (
              <Card key={r.id} className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-mono text-sm font-semibold text-zinc-400">{r.request_code}</p>
                    <p className="font-display text-3xl uppercase leading-none text-white">{r.service.name}</p>
                  </div>
                  <HomeServiceStatusBadge status={r.status} />
                </div>
                <p className="font-mono text-sm text-zinc-300">
                  {formatDateShort(r.scheduled_at ?? r.preferred_at, r.branch.timezone)} ·{" "}
                  {formatTime(r.scheduled_at ?? r.preferred_at, r.branch.timezone)} {tzLabel(r.branch.timezone)} ·{" "}
                  {r.people_count} orang
                </p>
                <p className="text-sm text-zinc-400">{r.address}</p>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="font-display text-3xl leading-none text-white">{rupiah(r.total_price)}</p>
                  {r.capster ? <Badge tone="blue">Capster: {r.capster.name}</Badge> : null}
                </div>
                {r.admin_note ? <p className="text-xs text-zinc-500">Catatan admin: {r.admin_note}</p> : null}
                {r.status === "requested" || r.status === "confirmed" ? (
                  <form action={cancelHomeServiceAction}>
                    <input type="hidden" name="request_id" value={r.id} />
                    <SubmitButton variant="danger" size="sm" pendingLabel="…">
                      Batalkan
                    </SubmitButton>
                  </form>
                ) : null}
              </Card>
            ))}
          </div>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <Display as="h2" className="mb-4 text-4xl text-white">
            Riwayat potong
          </Display>
          {history.length === 0 ? (
            <p className="text-sm text-zinc-500">Belum ada riwayat.</p>
          ) : (
            <ul className="divide-y divide-line">
              {history.map((b) => (
                <li key={b.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <Link href={`/booking/${b.booking_code}`} className="min-w-0 hover:underline">
                    <p className="truncate font-semibold text-white">
                      {b.service.name} · {b.branch.name}
                    </p>
                    <p className="font-mono text-xs text-zinc-500">
                      {formatDateShort(b.scheduled_at, b.branch.timezone)} · {b.capster?.name ?? "—"} · {b.booking_code}
                    </p>
                  </Link>
                  <div className="flex items-center gap-2">
                    {b.points_awarded > 0 ? <Badge tone="green">+{b.points_awarded}</Badge> : null}
                    <BookingStatusBadge status={b.status} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <Display as="h2" className="mb-4 text-4xl text-white">
            Mutasi poin
          </Display>
          {points.length === 0 ? (
            <p className="text-sm text-zinc-500">Poin pertama masuk setelah potong pertama selesai.</p>
          ) : (
            <ul className="space-y-3">
              {points.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white">{REASON_LABEL[p.reason] ?? p.reason}</p>
                    <p className="truncate text-xs text-zinc-500">{p.note}</p>
                  </div>
                  <span
                    className={
                      p.delta > 0
                        ? "font-mono font-semibold text-emerald-400"
                        : "font-mono font-semibold text-pole-red-hi"
                    }
                  >
                    {p.delta > 0 ? "+" : ""}
                    {p.delta}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <Display as="h2" className="mb-4 text-4xl text-white">
            Profil
          </Display>
          <ProfileForm fullName={profile.full_name} phone={profile.phone ?? ""} email={profile.email ?? ""} />
        </Card>
        <div id="password" className="scroll-mt-20">
          <Card>
            <Display as="h2" className="mb-4 text-4xl text-white">
              Ganti password
            </Display>
            <ChangePasswordForm />
          </Card>
        </div>
      </div>
    </div>
  );
}
