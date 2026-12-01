import Link from "next/link";
import { Suspense } from "react";
import { brandParts } from "@/lib/brand";
import { getCurrentTenant } from "@/lib/tenant";
import { cn } from "@/lib/format";

function PoleMark() {
  return (
    <span
      aria-hidden
      className="pole-stripes animate-pole h-8 w-3.5 rounded-full ring-1 ring-pole-red/80 transition group-hover:glow-red"
    />
  );
}

async function TenantWordmark({ className, href }: { className?: string; href: string }) {
  const tenant = await getCurrentTenant();
  const { short, rest } = brandParts(tenant);
  return (
    <Link href={href} className={cn("group inline-flex items-center gap-2.5", className)} aria-label={tenant.name}>
      <PoleMark />
      <span className="font-display text-[26px] uppercase leading-none tracking-[0.04em] text-white">
        {short}
        <span className="text-pole-red">.</span>
        {rest ? <span className="ml-1 hidden text-zinc-400 sm:inline">{rest}</span> : null}
      </span>
    </Link>
  );
}

/** Logo toko saat ini (nama dari data toko; dirender di dalam Suspense). */
export function Logo({ className, href = "/" }: { className?: string; href?: string }) {
  return (
    <Suspense
      fallback={
        <span className={cn("inline-flex items-center gap-2.5", className)}>
          <PoleMark />
          <span className="h-5 w-24 animate-pulse rounded bg-white/10" />
        </span>
      }
    >
      <TenantWordmark className={className} href={href} />
    </Suspense>
  );
}
