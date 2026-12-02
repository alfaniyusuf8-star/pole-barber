import Link from "next/link";
import { Suspense } from "react";
import { Menu } from "lucide-react";
import { Logo } from "@/components/site/logo";
import { NavAuth, NavAuthFallback } from "@/components/site/nav-auth";
import { getSite } from "@/lib/site-server";
import { sectionText, type SectionId } from "@/lib/site";

const HREF: Partial<Record<SectionId, string>> = {
  booking: "/#booking",
  status: "/#status",
  capster: "/capsters",
  lookbook: "/lookbook",
  membership: "/membership",
  home_service: "/home-service",
  about: "/#about",
  locations: "/#locations",
};

/** Menu mengikuti section yang ditampilkan (urutan dari editor Tampilan website). */
async function navItems() {
  const { site } = await getSite();
  return site.sections
    .filter((s) => s.visible && HREF[s.id] && sectionText(site, s.id).nav)
    .slice(0, 7)
    .map((s) => ({ href: HREF[s.id]!, label: sectionText(site, s.id).nav }));
}

async function DesktopNav() {
  const items = await navItems();
  return (
    <>
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          className="rounded-full px-3 py-2 font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-zinc-400 transition hover:bg-white/5 hover:text-white"
        >
          {item.label}
        </Link>
      ))}
    </>
  );
}

async function MobileNav() {
  const items = await navItems();
  return (
    <>
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          className="block rounded-xl px-3 py-2.5 font-mono text-xs font-semibold uppercase tracking-[0.16em] text-zinc-300 hover:bg-white/5 hover:text-white"
        >
          {item.label}
        </Link>
      ))}
    </>
  );
}

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-ink/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <Logo />
        <nav className="hidden items-center gap-1 lg:flex" aria-label="Navigasi utama">
          <Suspense fallback={null}>
            <DesktopNav />
          </Suspense>
        </nav>
        <div className="flex items-center gap-2">
          <Suspense fallback={<NavAuthFallback />}>
            <NavAuth />
          </Suspense>
          <details className="group relative lg:hidden">
            <summary
              className="grid size-9 cursor-pointer list-none place-items-center rounded-full border border-white/20 text-white [&::-webkit-details-marker]:hidden"
              aria-label="Buka menu"
            >
              <Menu className="size-4" />
            </summary>
            <nav className="absolute right-0 top-12 w-56 rounded-2xl border border-line bg-ink-2 p-2 shadow-2xl">
              <Suspense fallback={null}>
                <MobileNav />
              </Suspense>
            </nav>
          </details>
        </div>
      </div>
    </header>
  );
}
