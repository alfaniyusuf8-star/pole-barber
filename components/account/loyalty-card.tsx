import { Crown, Gift } from "lucide-react";
import { TIER_ACCENT } from "@/lib/constants";
import { cn } from "@/lib/format";
import { formatDateShort } from "@/lib/time";
import type { Loyalty, MembershipTier } from "@/lib/types";
import { CopyButton } from "@/components/ui/copy-button";

export function LoyaltyCard({
  loyalty,
  tiers,
  referralLink,
}: {
  loyalty: Loyalty;
  tiers: MembershipTier[];
  referralLink: string;
}) {
  const current = tiers.find((t) => t.code === loyalty.tier?.tier_code);
  const accent = TIER_ACCENT[current?.accent ?? "zinc"] ?? TIER_ACCENT.zinc;
  const base = current?.min_points ?? 0;
  const next = loyalty.next_tier;
  const progress = next
    ? Math.min(100, Math.max(0, ((loyalty.lifetime_points - base) / Math.max(1, next.min_points - base)) * 100))
    : 100;

  return (
    <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
      <div
        className={cn("relative overflow-hidden rounded-[2rem] border bg-ink-2 p-6 sm:p-8", accent.ring, accent.glow)}
      >
        <div className="pole-stripes-dim absolute -right-16 top-6 h-8 w-72 rotate-[-20deg] opacity-40" aria-hidden />
        <p className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.22em] text-zinc-400">
          <Crown className={cn("size-4", accent.text)} /> Tier kamu
          {loyalty.tier?.via === "membership" && loyalty.tier.membership_ends_at
            ? ` · membership s/d ${formatDateShort(loyalty.tier.membership_ends_at, "Asia/Jakarta")}`
            : " · dari poin"}
        </p>
        <p className={cn("mt-2 font-display text-7xl uppercase leading-none", accent.text)} data-testid="tier-name">
          {loyalty.tier?.tier_name ?? "Member"}
        </p>
        <div className="mt-6 flex flex-wrap items-end gap-x-10 gap-y-4">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-zinc-500">Saldo poin</p>
            <p className="font-display text-6xl leading-none text-white" data-testid="points-balance">
              {loyalty.points_balance.toLocaleString("id-ID")}
            </p>
          </div>
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-zinc-500">Diskon otomatis</p>
            <p className="font-display text-4xl leading-none text-white">{loyalty.tier?.discount_percent ?? 0}%</p>
          </div>
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-zinc-500">Pengali poin</p>
            <p className="font-display text-4xl leading-none text-white">
              x{Number(loyalty.tier?.point_multiplier ?? 1)}
            </p>
          </div>
        </div>
        <div className="mt-6">
          <div className="h-2 overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full bg-pole-red glow-red" style={{ width: `${progress}%` }} />
          </div>
          <p className="mt-2 font-mono text-xs text-zinc-400">
            {next
              ? `${(next.min_points - loyalty.lifetime_points).toLocaleString("id-ID")} poin lagi ke ${next.name} (total ${loyalty.lifetime_points.toLocaleString("id-ID")})`
              : "Tier tertinggi — kamu legenda."}
          </p>
        </div>
      </div>

      <div className="rounded-[2rem] border border-pole-blue/60 bg-ink-2 p-6 glow-blue sm:p-8">
        <p className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.22em] text-zinc-400">
          <Gift className="size-4 text-pole-blue-hi" /> Kode referral
        </p>
        <p className="mt-2 font-mono text-4xl font-semibold tracking-[0.2em] text-white" data-testid="referral-code">
          {loyalty.referral_code}
        </p>
        <p className="mt-3 text-sm text-zinc-400">
          Teman daftar pakai kodemu lalu potong pertama kali: kamu <b className="text-white">+100 poin</b>, dia{" "}
          <b className="text-white">+50 poin</b>. Sudah {loyalty.referral_count} teman bergabung.
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          <CopyButton text={loyalty.referral_code} label="Salin kode" />
          <CopyButton text={referralLink} label="Salin link" variant="blue" />
        </div>
      </div>
    </div>
  );
}
