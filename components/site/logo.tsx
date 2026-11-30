import Link from "next/link";
import { BRAND } from "@/lib/constants";
import { cn } from "@/lib/format";

export function Logo({ className, href = "/" }: { className?: string; href?: string }) {
  return (
    <Link href={href} className={cn("group inline-flex items-center gap-2.5", className)} aria-label={BRAND.name}>
      <span
        aria-hidden
        className="pole-stripes animate-pole h-8 w-3.5 rounded-full ring-1 ring-pole-red/80 transition group-hover:glow-red"
      />
      <span className="font-display text-[26px] leading-none tracking-[0.04em] text-white">
        {BRAND.short}
        <span className="text-pole-red">.</span>
        <span className="ml-1 hidden text-zinc-400 sm:inline">BARBER CO</span>
      </span>
    </Link>
  );
}
