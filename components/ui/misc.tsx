import type { ReactNode } from "react";
import { CAPSTER_STATUS, TONE_GLOW } from "@/lib/constants";
import { cn, initials } from "@/lib/format";
import type { CapsterStatus } from "@/lib/types";

/** Strip barber pole (merah-putih-biru) bergerak. */
export function PoleStripe({ className, animated = true }: { className?: string; animated?: boolean }) {
  return <div aria-hidden className={cn("pole-stripes h-2 w-full", animated && "animate-pole", className)} />;
}

export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn("font-mono text-[11px] font-semibold uppercase tracking-[0.28em]", className)}>{children}</p>;
}

/** Headline billboard: Bebas Neue, besar, rapat. */
export function Display({
  as: Tag = "h2",
  children,
  className,
}: {
  as?: "h1" | "h2" | "h3";
  children: ReactNode;
  className?: string;
}) {
  return <Tag className={cn("font-display uppercase leading-[0.86] tracking-tight", className)}>{children}</Tag>;
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-2xl bg-white/[0.06]", className)} />;
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("rounded-3xl border border-line bg-ink-2 p-5 sm:p-6", className)}>{children}</div>;
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-3xl border border-dashed border-line px-6 py-12 text-center">
      <p className="font-display text-3xl uppercase text-zinc-300">{title}</p>
      {children ? <div className="mt-2 text-sm text-zinc-500">{children}</div> : null}
    </div>
  );
}

const AVATAR_SIZES = {
  sm: "size-10 text-base",
  md: "size-14 text-xl",
  lg: "size-24 text-4xl",
  xl: "size-40 text-6xl",
} as const;

/** Foto capster atau inisial, dengan ring menyala sesuai status. */
export function CapsterAvatar({
  name,
  photoUrl,
  status,
  size = "md",
  className,
}: {
  name: string;
  photoUrl?: string | null;
  status?: CapsterStatus;
  size?: keyof typeof AVATAR_SIZES;
  className?: string;
}) {
  const glow = status && status !== "off" ? TONE_GLOW[CAPSTER_STATUS[status].tone] : "";
  return (
    <div
      className={cn(
        "relative grid shrink-0 place-items-center overflow-hidden rounded-full border border-line bg-ink-4 font-display text-white",
        AVATAR_SIZES[size],
        glow,
        className,
      )}
    >
      {photoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photoUrl} alt={name} className="absolute inset-0 size-full object-cover" loading="lazy" />
      ) : (
        <span aria-hidden>{initials(name)}</span>
      )}
    </div>
  );
}

export function FormAlert({ tone, children }: { tone: "error" | "success" | "info"; children: ReactNode }) {
  const styles = {
    error: "border-pole-red/50 bg-pole-red/10 text-pole-red-hi",
    success: "border-emerald-500/45 bg-emerald-500/10 text-emerald-300",
    info: "border-pole-blue/50 bg-pole-blue/10 text-pole-blue-hi",
  }[tone];
  return (
    <div role={tone === "error" ? "alert" : "status"} className={cn("rounded-2xl border px-4 py-3 text-sm", styles)}>
      {children}
    </div>
  );
}

export function StatTile({
  label,
  value,
  tone = "white",
  sub,
}: {
  label: string;
  value: ReactNode;
  tone?: "white" | "red" | "blue" | "green" | "amber";
  sub?: ReactNode;
}) {
  const color = {
    white: "text-white",
    red: "text-pole-red-hi",
    blue: "text-pole-blue-hi",
    green: "text-emerald-400",
    amber: "text-amber-400",
  }[tone];
  return (
    <div className="rounded-2xl border border-line bg-ink-2 px-4 py-3">
      <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-zinc-500">{label}</p>
      <p className={cn("mt-1 font-display text-4xl leading-none", color)}>{value}</p>
      {sub ? <p className="mt-1 text-xs text-zinc-500">{sub}</p> : null}
    </div>
  );
}
