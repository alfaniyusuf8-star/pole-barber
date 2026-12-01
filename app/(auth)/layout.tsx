import type { ReactNode } from "react";
import { tenantMetadata } from "@/lib/tenant-metadata";
import { Logo } from "@/components/site/logo";
import { PoleStripe } from "@/components/ui/misc";

export async function generateMetadata() {
  return tenantMetadata();
}

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <aside className="relative hidden overflow-hidden border-r border-white/10 bg-ink lg:block">
        <div className="grid-noise absolute inset-0" aria-hidden />
        <div className="relative flex h-full flex-col justify-between p-10">
          <Logo />
          <div>
            <p className="font-display text-[9rem] uppercase leading-[0.8] tracking-tight text-white">
              Duduk.
              <br />
              <span className="text-pole-red text-glow-red">Potong.</span>
              <br />
              <span className="text-pole-blue-hi text-glow-blue">Jalan.</span>
            </p>
            <p className="mt-6 max-w-sm text-zinc-400">
              Satu akun untuk booking di semua cabang, kumpulkan poin, dan pantau antrian secara live.
            </p>
          </div>
          <PoleStripe className="h-3 rounded-full" />
        </div>
      </aside>
      <main className="flex flex-col px-5 py-8 sm:px-10">
        <div className="lg:hidden">
          <Logo />
        </div>
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-10">{children}</div>
      </main>
    </div>
  );
}
