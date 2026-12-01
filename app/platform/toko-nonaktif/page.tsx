import type { Metadata } from "next";
import { Display } from "@/components/ui/misc";

export const metadata: Metadata = { title: "Barbershop sedang nonaktif", robots: { index: false } };

export default function TenantSuspended() {
  return (
    <div className="mx-auto flex max-w-2xl flex-1 flex-col items-center justify-center gap-6 px-6 py-24 text-center">
      <span className="rounded-full border border-amber-500/45 bg-amber-500/15 px-4 py-2 font-mono text-xs uppercase tracking-[0.18em] text-amber-400">
        Nonaktif sementara
      </span>
      <Display as="h1" className="text-5xl text-white">
        Booking online sedang ditutup.
      </Display>
      <p className="text-zinc-400">
        Barbershop ini sedang tidak menerima booking online. Hubungi barbershop langsung, atau coba lagi nanti.
      </p>
      <p className="text-sm text-zinc-500">Pemilik toko? Masuk ke /admin untuk melihat status langganan.</p>
    </div>
  );
}
