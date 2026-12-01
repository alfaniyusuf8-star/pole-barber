import type { ReactNode } from "react";
import Link from "next/link";
import { PLATFORM } from "@/lib/constants";
import { PoleStripe } from "@/components/ui/misc";
import { buttonClass } from "@/components/ui/button";

// Situs platform (domain utama): bukan milik toko mana pun.
export default function PlatformLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-white/10 bg-ink">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-3">
            <span aria-hidden className="pole-stripes animate-pole h-8 w-3.5 rounded-full ring-1 ring-pole-red/80" />
            <span className="font-display text-[26px] uppercase leading-none tracking-[0.04em] text-white">
              {PLATFORM.name}
            </span>
          </Link>
          <nav className="flex items-center gap-2">
            <Link href="/#harga" className={buttonClass("ghost", "sm", "hidden sm:inline-flex")}>
              Harga
            </Link>
            <Link href="/daftar" className={buttonClass("primary", "sm")}>
              Coba gratis
            </Link>
          </nav>
        </div>
        <PoleStripe className="h-1" />
      </header>
      <main className="flex flex-1 flex-col">{children}</main>
      <footer className="border-t border-white/10 py-6 text-center font-mono text-[11px] uppercase tracking-[0.2em] text-zinc-600">
        © {PLATFORM.name}
      </footer>
    </div>
  );
}
