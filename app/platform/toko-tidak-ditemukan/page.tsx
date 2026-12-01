import type { Metadata } from "next";
import { platformUrl } from "@/lib/platform";
import { buttonClass } from "@/components/ui/button";
import { Display } from "@/components/ui/misc";

export const metadata: Metadata = { title: "Barbershop tidak ditemukan", robots: { index: false } };

export default function TenantNotFound() {
  return (
    <div className="mx-auto flex max-w-2xl flex-1 flex-col items-center justify-center gap-6 px-6 py-24 text-center">
      <p className="font-display text-[clamp(6rem,24vw,12rem)] leading-[0.8] text-pole-red text-glow-red">404</p>
      <Display as="h1" className="text-5xl text-white">
        Barbershop ini belum terdaftar.
      </Display>
      <p className="text-zinc-400">Cek lagi alamatnya. Mungkin ada salah ketik di nama tokonya.</p>
      <a href={platformUrl()} className={buttonClass("primary", "lg")}>
        Ke halaman utama
      </a>
    </div>
  );
}
