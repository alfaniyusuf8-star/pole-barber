import Link from "next/link";
import { LOOKBOOK_CATEGORIES } from "@/lib/constants";
import { cn } from "@/lib/format";
import type { LookbookEntry } from "@/lib/data/public";

function hash(input: string) {
  let h = 0;
  for (let i = 0; i < input.length; i++) h = (h * 31 + input.charCodeAt(i)) | 0;
  return Math.abs(h);
}

/** Placeholder tipografis untuk item tanpa foto (admin bisa upload foto asli). */
export function LookbookPlaceholder({ title, category }: { title: string; category: string }) {
  const h = hash(title);
  const top = 18 + (h % 50);
  const rotate = h % 2 === 0 ? "-rotate-12" : "rotate-12";
  return (
    <div className="relative aspect-[4/5] overflow-hidden bg-ink-3">
      <div className="grid-noise absolute inset-0" aria-hidden />
      <div
        aria-hidden
        className={cn("pole-stripes-dim absolute -left-10 -right-10 h-10 opacity-70", rotate)}
        style={{ top: `${top}%` }}
      />
      <div className="absolute inset-0 flex flex-col justify-end p-5">
        <p className="font-display text-6xl uppercase leading-[0.8] text-white/90">
          {LOOKBOOK_CATEGORIES[category] ?? category}
        </p>
        <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.24em] text-zinc-500">foto menyusul</p>
      </div>
    </div>
  );
}

export function LookbookCard({ item }: { item: LookbookEntry }) {
  return (
    <figure className="group relative overflow-hidden rounded-3xl border border-line bg-ink-2 transition hover:border-pole-red hover:glow-red">
      {item.image_url ? (
        <div className="relative aspect-[4/5] overflow-hidden">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={item.image_url}
            alt={item.title}
            loading="lazy"
            className="absolute inset-0 size-full object-cover transition duration-500 group-hover:scale-105"
          />
        </div>
      ) : (
        <LookbookPlaceholder title={item.title} category={item.category} />
      )}
      <figcaption className="flex items-end justify-between gap-3 p-4">
        <div className="min-w-0">
          <p className="truncate font-display text-2xl uppercase leading-none text-white">{item.title}</p>
          <p className="mt-1 truncate text-xs text-zinc-400">
            {item.capster ? (
              <Link href={`/capsters/${item.capster.slug}`} className="text-pole-blue-hi hover:underline">
                {item.capster.name}
              </Link>
            ) : null}
            {item.branch ? ` · ${item.branch.name}` : ""}
          </p>
        </div>
        <span className="shrink-0 rounded-full border border-white/20 px-2 py-1 font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-300">
          {LOOKBOOK_CATEGORIES[item.category] ?? item.category}
        </span>
      </figcaption>
    </figure>
  );
}

export function CategoryPills({
  categories,
  active,
  hrefFor,
  tone = "dark",
}: {
  categories: string[];
  active: string | null;
  hrefFor: (cat: string | null) => string;
  tone?: "dark" | "light";
}) {
  const pill = (cat: string | null, label: string) => {
    const isActive = active === cat;
    return (
      <Link
        key={cat ?? "all"}
        href={hrefFor(cat)}
        scroll={false}
        aria-current={isActive ? "page" : undefined}
        className={cn(
          "rounded-full border px-4 py-2 font-mono text-[11px] font-semibold uppercase tracking-[0.16em] transition",
          isActive
            ? "border-pole-red bg-pole-red text-white glow-red"
            : tone === "dark"
              ? "border-white/20 text-zinc-300 hover:border-white hover:text-white"
              : "border-ink/25 text-ink hover:border-ink",
        )}
      >
        {label}
      </Link>
    );
  };
  return (
    <nav aria-label="Filter kategori" className="flex flex-wrap gap-2">
      {pill(null, "Semua")}
      {categories.map((c) => pill(c, LOOKBOOK_CATEGORIES[c] ?? c))}
    </nav>
  );
}
