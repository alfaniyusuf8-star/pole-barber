import Link from "next/link";
import { Suspense } from "react";
import { Menu } from "lucide-react";
import { Logo } from "@/components/site/logo";
import { NavAuth, NavAuthFallback } from "@/components/site/nav-auth";

const NAV = [
  { href: "/#booking", label: "Booking" },
  { href: "/#status", label: "Status live" },
  { href: "/lookbook", label: "Lookbook" },
  { href: "/capsters", label: "Capster" },
  { href: "/membership", label: "Membership" },
  { href: "/home-service", label: "Home service" },
];

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-ink/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <Logo />
        <nav className="hidden items-center gap-1 lg:flex" aria-label="Navigasi utama">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="rounded-full px-3 py-2 font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-zinc-400 transition hover:bg-white/5 hover:text-white"
            >
              {item.label}
            </Link>
          ))}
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
              {NAV.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="block rounded-xl px-3 py-2.5 font-mono text-xs font-semibold uppercase tracking-[0.16em] text-zinc-300 hover:bg-white/5 hover:text-white"
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          </details>
        </div>
      </div>
    </header>
  );
}
