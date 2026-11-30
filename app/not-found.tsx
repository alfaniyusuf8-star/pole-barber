import Link from "next/link";
import { buttonClass } from "@/components/ui/button";
import { PoleStripe } from "@/components/ui/misc";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-8 px-6 text-center">
      <p className="font-display text-[clamp(7rem,30vw,16rem)] leading-[0.8] text-pole-red text-glow-red">404</p>
      <div>
        <p className="font-display text-5xl uppercase text-white">Potongan ini tidak ada.</p>
        <p className="mt-2 text-zinc-400">Halaman yang kamu cari sudah dipangkas atau belum pernah tumbuh.</p>
      </div>
      <PoleStripe className="h-2 max-w-xs rounded-full" />
      <Link href="/" className={buttonClass("primary", "lg")}>
        Kembali ke beranda
      </Link>
    </main>
  );
}
