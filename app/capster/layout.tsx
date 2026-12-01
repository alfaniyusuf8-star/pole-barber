import Link from "next/link";
import type { ReactNode } from "react";
import { LogOut, ScanLine } from "lucide-react";
import { signOutAction } from "@/app/actions/auth";
import { tenantMetadata } from "@/lib/tenant-metadata";
import { Logo } from "@/components/site/logo";
import { buttonClass } from "@/components/ui/button";
import { PoleStripe } from "@/components/ui/misc";

export async function generateMetadata() {
  return tenantMetadata("Konsol capster");
}

export default function CapsterLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-40 border-b border-white/10 bg-ink/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-4">
            <Logo href="/capster" />
            <span className="hidden rounded-full border border-pole-red/60 px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.22em] text-pole-red-hi sm:inline">
              Konsol capster
            </span>
          </div>
          <nav className="flex items-center gap-2">
            <Link href="/checkin" className={buttonClass("outline", "sm")}>
              <ScanLine className="size-4" /> Check-in QR
            </Link>
            <Link href="/account#password" className={buttonClass("ghost", "sm", "hidden sm:inline-flex")}>
              Akun
            </Link>
            <Link href="/" className={buttonClass("ghost", "sm", "hidden sm:inline-flex")}>
              Situs
            </Link>
            <form action={signOutAction}>
              <button type="submit" className={buttonClass("ghost", "sm", "px-3")} aria-label="Keluar">
                <LogOut className="size-4" />
              </button>
            </form>
          </nav>
        </div>
        <PoleStripe className="h-1" />
      </header>
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">{children}</main>
    </div>
  );
}
