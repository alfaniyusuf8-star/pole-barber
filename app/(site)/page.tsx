import { Suspense, type ReactNode } from "react";
import { ArrowDown, ArrowRight, MapPin, Phone, Star } from "lucide-react";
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
import { getSite } from "@/lib/site-server";
import { SECTION_META, heroText, parseHeroTitle, sectionTitle, type SectionId, type SiteSettings } from "@/lib/site";
import { tzLabel } from "@/lib/time";
import { cn } from "@/lib/format";
import { ButtonLink } from "@/components/ui/button";
import { Display, Eyebrow, PoleStripe, Skeleton } from "@/components/ui/misc";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
type Surface = "dark" | "light";

async function HeroEyebrow() {
  const [tenant, branches] = await Promise.all([getCurrentTenant(), getBranches()]);
  const cities = Array.from(new Set(branches.map((b) => b.city.split(",")[0]!.trim()).filter(Boolean)));
  return <>{[tenant.name, ...cities.slice(0, 4)].join(" · ")}</>;
}

export default function HomePage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<Skeleton className="m-6 h-[70vh]" />}>
      <Home searchParams={searchParams} />
    </Suspense>
  );
}

async function Home({ searchParams }: { searchParams: SearchParams }) {
  const { site } = await getSite();
  const visible = site.sections.filter((s) => s.visible);
  return (
    <>
      <Hero site={site} />
      {visible.map((s) => (
        <SiteSection key={s.id} id={s.id} site={site} searchParams={searchParams} />
      ))}
    </>
  );
}

// ---------------------------------------------------------------- HERO
function Hero({ site }: { site: SiteSettings }) {
  const hero = heroText(site);
  const bookingVisible = site.sections.some((s) => s.id === "booking" && s.visible);
  const lines = parseHeroTitle(hero.title);
  const image = site.hero.image_url;
  return (
    <section className="relative overflow-hidden bg-ink" data-testid="hero">
      {image ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={image} alt="" className="absolute inset-0 size-full object-cover" />
          <div className="absolute inset-0 bg-ink/70" aria-hidden />
        </>
      ) : (
        <div className="grid-noise absolute inset-0" aria-hidden />
      )}
      <div className="relative mx-auto grid max-w-7xl gap-10 px-4 pb-16 pt-14 sm:px-6 lg:grid-cols-[1fr_auto] lg:pb-24 lg:pt-20">
        <div>
          <Eyebrow className="text-pole-red-hi">
            <Suspense fallback="Barbershop">
              <HeroEyebrow />
            </Suspense>
          </Eyebrow>
          <Display as="h1" className="mt-5 text-[clamp(4rem,12vw,11rem)] text-white">
            {lines.map((line, i) => (
              <span key={i} className="block">
                {line.map((t, j) =>
                  t.tone === "plain" ? (
                    <span key={j}>{t.text}</span>
                  ) : (
                    <span
                      key={j}
                      className={
                        t.tone === "primary" ? "text-pole-red text-glow-red" : "text-pole-blue-hi text-glow-blue"
                      }
                    >
                      {t.text}
                    </span>
                  ),
                )}
              </span>
            ))}
          </Display>
          <p className="mt-6 max-w-xl whitespace-pre-line text-lg text-zinc-300">{hero.subtitle}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            {bookingVisible ? (
              <ButtonLink href="#booking" size="lg">
                {hero.cta_label} <ArrowDown className="size-5" />
              </ButtonLink>
            ) : null}
            {site.sections.some((s) => s.id === "status" && s.visible) ? (
              <ButtonLink href="#status" variant="outline" size="lg">
                Status live
              </ButtonLink>
            ) : null}
          </div>
        </div>
        {!image ? (
          <div className="hero-pole hidden items-center lg:flex" aria-hidden>
            <div className="relative flex flex-col items-center">
              <div className="h-6 w-28 rounded-t-3xl border border-white/30 bg-ink-3" />
              <div className="pole-stripes animate-pole h-[30rem] w-20 rounded-full border-2 border-pole-red glow-red" />
              <div className="h-6 w-28 rounded-b-3xl border border-white/30 bg-ink-3" />
            </div>
          </div>
        ) : null}
      </div>
      <PoleStripe className="h-2" />
    </section>
  );
}

// ---------------------------------------------------------------- KERANGKA SECTION
function Shell({
  id,
  surface,
  eyebrow,
  title,
  aside,
  children,
  light = false,
}: {
  id: string;
  surface: Surface;
  eyebrow: string;
  title: string;
  aside?: ReactNode;
  children: ReactNode;
  light?: boolean;
}) {
  const dark = surface === "dark";
  return (
    <section
      id={id}
      data-section={id}
      className={cn("scroll-mt-16", dark ? "bg-ink" : "bg-paper text-ink", light && !dark && "light-scope")}
    >
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:py-24">
        <div className="mb-10 flex flex-wrap items-end justify-between gap-6">
          <div>
            <Eyebrow className={dark ? "text-pole-red-hi" : "text-pole-red-deep"}>{eyebrow}</Eyebrow>
            <Display className={cn("mt-3 text-[clamp(3.2rem,7.5vw,6.5rem)]", dark && "text-white")}>{title}</Display>
          </div>
          {aside}
        </div>
        {children}
      </div>
    </section>
  );
}

const SURFACE: Record<SectionId, Surface> = {
  booking: "light",
  status: "dark",
  capster: "light",
  lookbook: "dark",
  membership: "light",
  home_service: "dark",
  about: "light",
  gallery: "dark",
  testimonials: "light",
  faq: "dark",
  locations: "light",
};

async function SiteSection({
  id,
  site,
  searchParams,
}: {
  id: SectionId;
  site: SiteSettings;
  searchParams: SearchParams;
}) {
  const meta = SECTION_META[id];
  const title = sectionTitle(site, id);
  const surface = SURFACE[id];
  const domId = id === "home_service" ? "home-service" : id;

  switch (id) {
    case "booking":
      return (
        <Shell
          id={domId}
          surface={surface}
          light
          eyebrow={meta.eyebrow}
          title={title}
          aside={
            <p className="max-w-md text-zinc-700">
              Form booking muncul tepat di bawah cabang yang kamu pilih. Belum masuk? Pilihanmu disimpan dan kamu
              kembali ke langkah konfirmasi setelah login.
            </p>
          }
        >
          <Suspense fallback={<BookingSkeleton />}>
            <BookingSection searchParams={searchParams} basePath="/" surface="light" />
          </Suspense>
        </Shell>
      );
    case "status":
      return (
        <Shell id={domId} surface={surface} eyebrow={meta.eyebrow} title={title}>
          <Suspense fallback={<StatusSkeleton />}>
            <LiveStatusSection />
          </Suspense>
        </Shell>
      );
    case "capster":
      return (
        <Shell
          id={domId}
          surface={surface}
          eyebrow={meta.eyebrow}
          title={title}
          aside={
            <ButtonLink href="/capsters" variant="ink">
              Semua capster <ArrowRight className="size-4" />
            </ButtonLink>
          }
        >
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
        </Shell>
      );
    case "lookbook":
      return (
        <Shell
          id={domId}
          surface={surface}
          eyebrow={meta.eyebrow}
          title={title}
          aside={
            <ButtonLink href="/lookbook" variant="outline">
              Buka lookbook <ArrowRight className="size-4" />
            </ButtonLink>
          }
        >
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
        </Shell>
      );
    case "membership":
      return (
        <Shell id={domId} surface={surface} eyebrow={meta.eyebrow} title={title}>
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
              Lihat program loyalitas
            </ButtonLink>
          </div>
        </Shell>
      );
    case "home_service":
      return (
        <Shell id={domId} surface={surface} eyebrow={meta.eyebrow} title={title}>
          <Suspense fallback={<Skeleton className="h-36" />}>
            <HomeServiceTeaser />
          </Suspense>
        </Shell>
      );
    case "about":
      if (!site.about.body && !site.about.image_url) return null;
      return (
        <Shell id={domId} surface={surface} eyebrow={meta.eyebrow} title={title}>
          <div className={cn("grid items-center gap-10", site.about.image_url && "lg:grid-cols-2")}>
            <div className="space-y-4 whitespace-pre-line text-lg leading-relaxed text-zinc-800">{site.about.body}</div>
            {site.about.image_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={site.about.image_url}
                alt=""
                className="aspect-[4/3] w-full rounded-[2rem] border border-paper-line object-cover"
              />
            ) : null}
          </div>
        </Shell>
      );
    case "gallery":
      if (!site.gallery.length) return null;
      return (
        <Shell id={domId} surface={surface} eyebrow={meta.eyebrow} title={title}>
          <div className="columns-2 gap-3 sm:gap-4 lg:columns-4" data-testid="gallery">
            {site.gallery.map((src, i) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={src + i}
                src={src}
                alt=""
                loading="lazy"
                className="mb-3 w-full break-inside-avoid rounded-2xl border border-line object-cover sm:mb-4"
              />
            ))}
          </div>
        </Shell>
      );
    case "testimonials":
      if (!site.testimonials.length) return null;
      return (
        <Shell id={domId} surface={surface} eyebrow={meta.eyebrow} title={title}>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" data-testid="testimonials">
            {site.testimonials.map((t, i) => (
              <figure key={i} className="flex flex-col rounded-3xl border border-paper-line bg-paper-2 p-6">
                <div className="flex gap-0.5" aria-label={`${t.rating} dari 5 bintang`}>
                  {Array.from({ length: 5 }).map((_, k) => (
                    <Star
                      key={k}
                      className={cn(
                        "size-4",
                        k < t.rating ? "fill-pole-red-deep text-pole-red-deep" : "text-paper-line",
                      )}
                    />
                  ))}
                </div>
                <blockquote className="mt-4 flex-1 text-zinc-800">“{t.text}”</blockquote>
                <figcaption className="mt-5 font-mono text-xs uppercase tracking-[0.18em] text-zinc-600">
                  {t.name}
                </figcaption>
              </figure>
            ))}
          </div>
        </Shell>
      );
    case "faq":
      if (!site.faq.length) return null;
      return (
        <Shell id={domId} surface={surface} eyebrow={meta.eyebrow} title={title}>
          <div className="divide-y divide-line rounded-3xl border border-line bg-ink-2" data-testid="faq">
            {site.faq.map((f, i) => (
              <details key={i} className="group px-6 py-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-lg font-semibold text-white [&::-webkit-details-marker]:hidden">
                  {f.q}
                  <span className="text-2xl text-pole-red-hi transition group-open:rotate-45">+</span>
                </summary>
                <p className="mt-3 whitespace-pre-line text-zinc-400">{f.a}</p>
              </details>
            ))}
          </div>
        </Shell>
      );
    case "locations":
      return (
        <Shell id={domId} surface={surface} eyebrow={meta.eyebrow} title={title}>
          <Suspense fallback={<Skeleton className="h-64 bg-ink/10" />}>
            <Locations />
          </Suspense>
        </Shell>
      );
  }
}

async function Locations() {
  const branches = await getBranches();
  return (
    <div className="grid gap-5 lg:grid-cols-2" data-testid="locations">
      {branches.map((b) => {
        const q = encodeURIComponent(`${b.address}, ${b.city}`);
        const maps = b.maps_url || `https://www.google.com/maps/search/?api=1&query=${q}`;
        return (
          <article key={b.id} className="overflow-hidden rounded-3xl border border-paper-line bg-paper-2">
            <iframe
              title={`Peta ${b.name}`}
              src={`https://www.google.com/maps?q=${q}&output=embed`}
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              className="h-56 w-full border-0"
            />
            <div className="p-6">
              <p className="font-display text-4xl uppercase leading-none">{b.name}</p>
              <p className="mt-3 flex items-start gap-2 text-zinc-700">
                <MapPin className="mt-0.5 size-4 shrink-0 text-pole-red-deep" /> {b.address}, {b.city}
              </p>
              <p className="mt-1 font-mono text-sm text-zinc-600">
                Buka {b.open_time.slice(0, 5)}–{b.close_time.slice(0, 5)} {tzLabel(b.timezone)}
              </p>
              {b.phone ? (
                <p className="mt-1 flex items-center gap-2 font-mono text-sm text-zinc-700">
                  <Phone className="size-4 text-pole-blue-deep" /> {b.phone}
                </p>
              ) : null}
              <div className="mt-5">
                <ButtonLink href={maps} variant="ink" size="sm">
                  Petunjuk arah
                </ButtonLink>
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}
