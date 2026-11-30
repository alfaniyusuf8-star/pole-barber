import type { Metadata } from "next";
import { Suspense } from "react";
import { getLookbook, getLookbookCategories } from "@/lib/data/public";
import { LOOKBOOK_CATEGORIES } from "@/lib/constants";
import { CategoryPills, LookbookCard } from "@/components/lookbook/lookbook-card";
import { Display, EmptyState, Eyebrow, Skeleton } from "@/components/ui/misc";
import { ButtonLink } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Lookbook",
  description: "Galeri hasil potong dari capster kami — fade, crop, pompadour, undercut, dan lainnya.",
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function LookbookPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:py-20">
      <Eyebrow className="text-pole-red-hi">Lookbook</Eyebrow>
      <Display as="h1" className="mb-4 mt-3 text-[clamp(3.5rem,9vw,8rem)] text-white">
        Tunjuk. Duduk. Jadi.
      </Display>
      <p className="mb-10 max-w-2xl text-zinc-400">
        Semua hasil karya capster kami. Simpan model favoritmu, lalu tunjukkan ke capster saat booking.
      </p>
      <Suspense
        fallback={
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton key={i} className="aspect-[4/5]" />
            ))}
          </div>
        }
      >
        <LookbookGallery searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

async function LookbookGallery({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const cat = typeof sp.cat === "string" && /^[a-z0-9-]+$/.test(sp.cat) ? sp.cat : null;
  const [items, categories] = await Promise.all([getLookbook({ category: cat ?? undefined }), getLookbookCategories()]);
  return (
    <div className="space-y-8">
      <CategoryPills categories={categories} active={cat} hrefFor={(c) => (c ? `/lookbook?cat=${c}` : "/lookbook")} />
      {items.length === 0 ? (
        <EmptyState title="Belum ada foto">
          Kategori {cat ? (LOOKBOOK_CATEGORIES[cat] ?? cat) : ""} masih kosong.
        </EmptyState>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4" data-testid="lookbook-grid">
          {items.map((item) => (
            <LookbookCard key={item.id} item={item} />
          ))}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-4 rounded-3xl border border-line bg-ink-2 p-6">
        <p className="flex-1 font-display text-3xl uppercase leading-none text-white">Sudah nemu modelnya?</p>
        <ButtonLink href="/#booking">Booking sekarang</ButtonLink>
      </div>
    </div>
  );
}
