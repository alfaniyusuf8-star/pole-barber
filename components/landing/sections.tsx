import Link from "next/link";
import { ArrowRight, Check, House, MapPin } from "lucide-react";
import { getSessionProfile } from "@/lib/auth";
import { currentTenantId, getCurrentTenant } from "@/lib/tenant";
import { createClient } from "@/lib/supabase/server";
import {
  getBranches,
  getCapsters,
  getCatalog,
  getLookbook,
  getLookbookCategories,
  getQueueCounts,
  getTiers,
} from "@/lib/data/public";
import { TIER_ACCENT } from "@/lib/constants";
import { cn, rupiah } from "@/lib/format";
import type { Loyalty, MyStamps } from "@/lib/types";
import { BookingWizard, type WizardInitial } from "@/components/booking/booking-wizard";
import { LiveStatusBoard } from "@/components/landing/live-status-board";
import { CategoryPills, LookbookCard } from "@/components/lookbook/lookbook-card";
import { ButtonLink } from "@/components/ui/button";
import { CapsterAvatar, Skeleton } from "@/components/ui/misc";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);

export async function LiveStatusSection() {
  const [branches, capsters, queue, tenantId] = await Promise.all([
    getBranches(),
    getCapsters(),
    getQueueCounts(),
    currentTenantId(),
  ]);
  return <LiveStatusBoard branches={branches} capsters={capsters} queue={queue} tenantId={tenantId} />;
}

export async function BookingSection({
  searchParams,
  basePath,
  surface,
}: {
  searchParams: SearchParams;
  basePath: string;
  surface: "light" | "dark";
}) {
  const sp = await searchParams;
  const [branches, catalog, capsters, queue, profile, tenantId] = await Promise.all([
    getBranches(),
    getCatalog(),
    getCapsters(),
    getQueueCounts(),
    getSessionProfile(),
    currentTenantId(),
  ]);

  let discountPercent = 0;
  let tierName: string | null = null;
  let vouchers: MyStamps["vouchers"] = [];
  if (profile) {
    const supabase = await createClient();
    const [{ data }, { data: stamps }] = await Promise.all([
      supabase.rpc("get_my_loyalty", { p_tenant_id: profile.tenant_id }),
      supabase.rpc("get_my_stamps", { p_tenant_id: profile.tenant_id }),
    ]);
    const loyalty = data as Loyalty | null;
    discountPercent = loyalty?.tier?.discount_percent ?? 0;
    tierName = loyalty?.tier?.tier_name ?? null;
    vouchers = (stamps as MyStamps | null)?.vouchers ?? [];
  }

  const initial: WizardInitial = {
    branch: str(sp.b),
    service: str(sp.s),
    capster: str(sp.c),
    date: str(sp.d),
    time: str(sp.t),
  };

  return (
    <BookingWizard
      key={JSON.stringify(initial)}
      branches={branches}
      catalog={catalog}
      capsters={capsters}
      queue={queue}
      initial={initial}
      isLoggedIn={Boolean(profile)}
      discountPercent={discountPercent}
      tierName={tierName}
      serverNow={new Date().toISOString()}
      basePath={basePath}
      surface={surface}
      tenantId={tenantId}
      vouchers={vouchers}
    />
  );
}

export function BookingSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid gap-3 md:grid-cols-3">
        <Skeleton className="h-40 bg-ink/10" />
        <Skeleton className="h-40 bg-ink/10" />
        <Skeleton className="h-40 bg-ink/10" />
      </div>
    </div>
  );
}

export function StatusSkeleton() {
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Skeleton className="h-80" />
      <Skeleton className="h-80" />
      <Skeleton className="h-80" />
    </div>
  );
}

export async function LookbookPreviewSection() {
  const [items, categories] = await Promise.all([getLookbook({ limit: 8 }), getLookbookCategories()]);
  return (
    <div className="space-y-8">
      <CategoryPills categories={categories} active={null} hrefFor={(c) => (c ? `/lookbook?cat=${c}` : "/lookbook")} />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {items.map((item) => (
          <LookbookCard key={item.id} item={item} />
        ))}
      </div>
    </div>
  );
}

export async function CapsterGridSection() {
  const [capsters, branches] = await Promise.all([getCapsters(), getBranches()]);
  const branchName = new Map(branches.map((b) => [b.id, b.name]));
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {capsters.map((c) => (
        <Link
          key={c.id}
          href={`/capsters/${c.slug}`}
          className="group flex items-center gap-4 rounded-3xl border border-line bg-ink-2 p-4 text-white shadow-[0_18px_40px_-22px_rgba(0,0,0,0.65)] transition hover:border-pole-blue hover:glow-blue"
        >
          <CapsterAvatar name={c.name} photoUrl={c.photo_url} size="lg" />
          <div className="min-w-0">
            <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-zinc-500">
              {branchName.get(c.branch_id)} · {c.years_experience} th
            </p>
            <p className="font-display text-3xl uppercase leading-none">{c.name}</p>
            <p className="mt-2 line-clamp-1 text-sm text-zinc-400">{c.specialties.join(" · ")}</p>
            <span className="mt-2 inline-flex items-center gap-1 font-mono text-[11px] uppercase tracking-[0.16em] text-pole-blue-hi">
              Lihat profil <ArrowRight className="size-3.5 transition group-hover:translate-x-1" />
            </span>
          </div>
        </Link>
      ))}
    </div>
  );
}

function StampPromo({ goal, label }: { goal: number; label: string }) {
  return (
    <div className="mb-6 flex flex-wrap items-center gap-6 rounded-3xl border border-pole-red/50 bg-ink p-6 text-white glow-red">
      <div className="flex flex-wrap gap-1.5" aria-hidden>
        {Array.from({ length: goal }, (_, i) => (
          <span
            key={i}
            className={cn(
              "size-7 rounded-full border-2",
              i < goal - 1 ? "border-pole-red bg-pole-red" : "border-dashed border-white/40",
            )}
          />
        ))}
      </div>
      <div>
        <p className="font-display text-5xl uppercase leading-none">
          {goal}x potong = <span className="text-pole-red-hi">{label}</span>
        </p>
        <p className="mt-2 text-sm text-zinc-400">
          Stamp masuk otomatis ke akunmu setiap selesai potong (booking online atau walk-in dengan nomor HP terdaftar).
        </p>
      </div>
    </div>
  );
}

export async function MembershipSection() {
  const [tiers, tenant] = await Promise.all([getTiers(), getCurrentTenant()]);
  const stamp = tenant.loyalty_stamps_enabled ? (
    <StampPromo goal={tenant.stamp_goal} label={tenant.stamp_reward_label} />
  ) : null;
  if (!tenant.loyalty_points_enabled) return stamp;
  return (
    <>
      {stamp}
      <TierGrid tiers={tiers} />
    </>
  );
}

function TierGrid({ tiers }: { tiers: Awaited<ReturnType<typeof getTiers>> }) {
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      {tiers.map((t) => {
        const accent = TIER_ACCENT[t.accent] ?? TIER_ACCENT.zinc;
        const featured = t.code === "gold";
        return (
          <article
            key={t.id}
            className={cn(
              "relative flex flex-col rounded-3xl border bg-ink p-6 text-white",
              accent.ring,
              featured ? accent.glow : "",
            )}
          >
            {featured ? (
              <span className="absolute -top-3 left-6 rounded-full bg-pole-red px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-white glow-red">
                Paling laris
              </span>
            ) : null}
            <p className={cn("font-display text-5xl uppercase leading-none", accent.text)}>{t.name}</p>
            <p className="mt-2 font-mono text-xs uppercase tracking-[0.16em] text-zinc-400">
              {t.min_points > 0 ? `Otomatis di ${t.min_points.toLocaleString("id-ID")} poin` : "Gratis saat daftar"}
            </p>
            <ul className="mt-5 flex-1 space-y-2 text-sm text-zinc-300">
              {t.perks.map((perk) => (
                <li key={perk} className="flex gap-2">
                  <Check className={cn("mt-0.5 size-4 shrink-0", accent.text)} />
                  {perk}
                </li>
              ))}
            </ul>
            <div className="mt-6 border-t border-white/10 pt-4">
              {t.price > 0 ? (
                <p className="font-mono text-sm text-zinc-400">
                  atau langsung <b className="text-lg text-white">{rupiah(t.price)}</b> / {t.duration_days} hari
                </p>
              ) : (
                <p className="font-mono text-sm text-zinc-400">Mulai kumpulkan poin dari potong pertama</p>
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}

export async function HomeServiceTeaser() {
  const [branches, catalog] = await Promise.all([getBranches(), getCatalog()]);
  const enabled = branches.filter((b) => b.home_service_enabled);
  const prices = catalog
    .filter((c) => c.home_service_available && enabled.some((b) => b.id === c.branch_id))
    .map((c) => c.home_service_price + (enabled.find((b) => b.id === c.branch_id)?.home_service_fee ?? 0));
  const from = prices.length ? Math.min(...prices) : null;
  return (
    <div className="flex flex-col gap-6 rounded-[2rem] border border-pole-blue/60 bg-ink-2 p-6 glow-blue sm:p-8 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex items-start gap-4">
        <span className="grid size-14 shrink-0 place-items-center rounded-full bg-pole-blue text-white glow-blue">
          <House className="size-7" />
        </span>
        <div>
          <p className="font-display text-4xl uppercase leading-none text-white">
            {from ? `Mulai ${rupiah(from)}` : "Segera hadir"}
          </p>
          <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-zinc-400">
            <MapPin className="size-4 text-pole-blue-hi" />
            Tersedia dari: {enabled.length ? enabled.map((b) => b.name).join(", ") : "—"} · termasuk biaya transport
          </p>
        </div>
      </div>
      <ButtonLink href="/home-service" variant="blue" size="lg">
        Request home service
      </ButtonLink>
    </div>
  );
}
