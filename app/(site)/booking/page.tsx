import type { Metadata } from "next";
import { Suspense } from "react";
import { BookingSection, BookingSkeleton } from "@/components/landing/sections";
import { Display, Eyebrow } from "@/components/ui/misc";

export const metadata: Metadata = { title: "Booking" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function BookingPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <section id="booking" className="mx-auto max-w-7xl scroll-mt-16 px-4 py-14 sm:px-6 lg:py-20">
      <Eyebrow className="text-pole-red-hi">Booking online</Eyebrow>
      <Display as="h1" className="mb-10 mt-3 text-[clamp(3.5rem,8vw,7rem)] text-white">
        Kunci kursimu.
      </Display>
      <Suspense fallback={<BookingSkeleton />}>
        <BookingSection searchParams={searchParams} basePath="/booking" surface="dark" />
      </Suspense>
    </section>
  );
}
