import { Suspense } from "react";
import { ArrowDown, ArrowRight } from "lucide-react";
import {
  BookingSection,
  BookingSkeleton,
  CapsterGridSection,
  HomeServiceTeaser,
  LiveStatusSection,
  LookbookPreviewSection,
  MembershipSection,
  StatusSkeleton,
} from "@/components/landing/sections";
import { getBranches } from "@/lib/data/public";
import { getCurrentTenant } from "@/lib/tenant";
import { ButtonLink } from "@/components/ui/button";
import { Display, Eyebrow, PoleStripe, Skeleton } from "@/components/ui/misc";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

async function HeroEyebrow() {
  const [tenant, branches] = await Promise.all([getCurrentTenant(), getBranches()]);
  const cities = Array.from(new Set(branches.map((b) => b.city.split(",")[0]!.trim()).filter(Boolean)));
  return <>{[tenant.name, ...cities.slice(0, 4)].join(" · ")}</>;
}

export default function HomePage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <>
      {/* ============ HERO (gelap) ============ */}
      <section className="relative overflow-hidden bg-ink">
        <div className="grid-noise absolute inset-0" aria-hidden />
        <div className="relative mx-auto grid max-w-7xl gap-10 px-4 pb-16 pt-14 sm:px-6 lg:grid-cols-[1fr_auto] lg:pb-24 lg:pt-20">
          <div>
            <Eyebrow className="text-pole-red-hi">
              <Suspense fallback="Barbershop">
                <HeroEyebrow />
              </Suspense>
            </Eyebrow>
            <Display as="h1" className="mt-5 text-[clamp(4.5rem,13vw,11.5rem)] text-white">
              Potong
              <br />
              <span className="text-pole-red text-glow-red">tegas.</span>
              <br />
              Antri <span className="text-pole-blue-hi text-glow-blue">jelas.</span>
            </Display>
            <p className="mt-6 max-w-xl text-lg text-zinc-300">
              Pilih cabang, layanan, capster, dan jam dalam satu layar. Lihat siapa yang kosong dan berapa yang antri —
              live, detik ini juga.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <ButtonLink href="#booking" size="lg">
                Booking sekarang <ArrowDown className="size-5" />
              </ButtonLink>
              <ButtonLink href="#status" variant="outline" size="lg">
                Status live
              </ButtonLink>
            </div>
          </div>
          {/* tiang barber raksasa */}
          <div className="hidden items-center lg:flex" aria-hidden>
            <div className="relative flex flex-col items-center">
              <div className="h-6 w-28 rounded-t-3xl border border-white/30 bg-ink-3" />
              <div className="pole-stripes animate-pole h-[30rem] w-20 rounded-full border-2 border-pole-red glow-red" />
              <div className="h-6 w-28 rounded-b-3xl border border-white/30 bg-ink-3" />
            </div>
          </div>
        </div>
        <PoleStripe className="h-2" />
      </section>

      {/* ============ BOOKING EMBED (terang) ============ */}
      <section id="booking" className="light-scope scroll-mt-16 bg-paper text-ink">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:py-24">
          <div className="mb-10 flex flex-wrap items-end justify-between gap-6">
            <div>
              <Eyebrow className="text-pole-red-deep">Booking langsung di sini</Eyebrow>
              <Display className="mt-3 text-[clamp(3.5rem,8vw,7rem)]">Pilih cabang.</Display>
            </div>
            <p className="max-w-md text-zinc-700">
              Form booking muncul tepat di bawah cabang yang kamu pilih. Belum masuk? Pilihanmu disimpan dan kamu
              kembali ke langkah konfirmasi setelah login.
            </p>
          </div>
          <Suspense fallback={<BookingSkeleton />}>
            <BookingSection searchParams={searchParams} basePath="/" surface="light" />
          </Suspense>
        </div>
      </section>

      {/* ============ STATUS LIVE (gelap) ============ */}
      <section id="status" className="scroll-mt-16 bg-ink">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:py-24">
          <Eyebrow className="text-pole-blue-hi">Realtime</Eyebrow>
          <Display className="mb-8 mt-3 text-[clamp(3.5rem,8vw,7rem)] text-white">
            Siapa yang <span className="text-emerald-400">kosong?</span>
          </Display>
          <Suspense fallback={<StatusSkeleton />}>
            <LiveStatusSection />
          </Suspense>
        </div>
      </section>

      {/* ============ CAPSTER (terang) ============ */}
      <section id="capster" className="bg-paper text-ink">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:py-24">
          <div className="mb-10 flex flex-wrap items-end justify-between gap-6">
            <div>
              <Eyebrow className="text-pole-blue-deep">Tim kami</Eyebrow>
              <Display className="mt-3 text-[clamp(3.5rem,8vw,7rem)]">Kenalan dulu.</Display>
            </div>
            <ButtonLink href="/capsters" variant="ink">
              Semua capster <ArrowRight className="size-4" />
            </ButtonLink>
          </div>
          <Suspense
            fallback={
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {Array.from({ length: 6 }).map((_, i) => (
                  <Skeleton key={i} className="h-32 bg-ink/10" />
                ))}
              </div>
            }
          >
            <CapsterGridSection />
          </Suspense>
        </div>
      </section>

      {/* ============ LOOKBOOK (gelap) ============ */}
      <section id="lookbook" className="bg-ink">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:py-24">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-6">
            <div>
              <Eyebrow className="text-pole-red-hi">Lookbook</Eyebrow>
              <Display className="mt-3 text-[clamp(3.5rem,8vw,7rem)] text-white">Mau model apa?</Display>
            </div>
            <ButtonLink href="/lookbook" variant="outline">
              Buka lookbook <ArrowRight className="size-4" />
            </ButtonLink>
          </div>
          <Suspense
            fallback={
              <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="aspect-[4/5]" />
                ))}
              </div>
            }
          >
            <LookbookPreviewSection />
          </Suspense>
        </div>
      </section>

      {/* ============ MEMBERSHIP (terang) ============ */}
      <section id="membership" className="bg-paper text-ink">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:py-24">
          <div className="mb-10 flex flex-wrap items-end justify-between gap-6">
            <div>
              <Eyebrow className="text-pole-red-deep">Membership · poin · referral</Eyebrow>
              <Display className="mt-3 text-[clamp(3.5rem,8vw,7rem)]">Makin sering, makin murah.</Display>
            </div>
            <p className="max-w-md text-zinc-700">
              1 poin tiap Rp1.000. Tier naik otomatis dari poin, atau langsung aktifkan membership (konfirmasi manual
              oleh admin). Ajak teman pakai kode referral: kamu +100 poin, dia +50.
            </p>
          </div>
          <Suspense
            fallback={
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-80 bg-ink/10" />
                ))}
              </div>
            }
          >
            <MembershipSection />
          </Suspense>
          <div className="mt-8">
            <ButtonLink href="/membership" variant="ink" size="lg">
              Gabung membership
            </ButtonLink>
          </div>
        </div>
      </section>

      {/* ============ HOME SERVICE (gelap) ============ */}
      <section id="home-service" className="bg-ink">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:py-24">
          <Eyebrow className="text-pole-blue-hi">Home service</Eyebrow>
          <Display className="mb-8 mt-3 text-[clamp(3.5rem,8vw,7rem)] text-white">
            Capster datang <span className="text-pole-blue-hi text-glow-blue">ke rumah.</span>
          </Display>
          <Suspense fallback={<Skeleton className="h-36" />}>
            <HomeServiceTeaser />
          </Suspense>
        </div>
      </section>
    </>
  );
}
