import type { Metadata } from "next";
import { Suspense } from "react";
import { getBranches, getCapsters } from "@/lib/data/public";
import { CapsterGridSection } from "@/components/landing/sections";
import { Display, Eyebrow, Skeleton } from "@/components/ui/misc";

export const metadata: Metadata = { title: "Capster", description: "Kenali capster kami di semua cabang." };

export default function CapstersPage() {
  return (
    <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:py-20">
      <Eyebrow className="text-pole-blue-hi">Tim capster</Eyebrow>
      <Display as="h1" className="mb-4 mt-3 text-[clamp(3.5rem,9vw,8rem)] text-white">
        Pilih tanganmu.
      </Display>
      <Suspense fallback={<Skeleton className="h-6 w-72" />}>
        <CapsterCount />
      </Suspense>
      <div className="mt-10">
        <Suspense
          fallback={
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-32" />
              ))}
            </div>
          }
        >
          <CapsterGridSection />
        </Suspense>
      </div>
    </section>
  );
}

async function CapsterCount() {
  const [capsters, branches] = await Promise.all([getCapsters(), getBranches()]);
  return (
    <p className="max-w-2xl text-zinc-400">
      {capsters.length} capster di {branches.length} cabang. Klik profil untuk lihat spesialisasi, karya di lookbook,
      dan status kursinya secara live.
    </p>
  );
}
