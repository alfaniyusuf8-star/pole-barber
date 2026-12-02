import Link from "next/link";
import { Suspense } from "react";
import { MapPin, Phone } from "lucide-react";
import { getSite } from "@/lib/site-server";
import { DEFAULT_FOOTER_TAGLINE, waNumber } from "@/lib/site";
import { PLANS, subscriptionState } from "@/lib/plans";
import { PLATFORM } from "@/lib/constants";
import { platformUrl } from "@/lib/platform";
import { getBranches } from "@/lib/data/public";
import { getCurrentTenant } from "@/lib/tenant";
import { tzLabel } from "@/lib/time";
import { Logo } from "@/components/site/logo";
import { PoleStripe, Skeleton } from "@/components/ui/misc";

async function FooterBranches() {
  const branches = await getBranches();
  return (
    <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {branches.map((b) => (
        <li key={b.id}>
          <p className="font-display text-2xl uppercase leading-none text-white">{b.name}</p>
          <p className="mt-2 flex items-start gap-2 text-sm text-zinc-400">
            <MapPin className="mt-0.5 size-4 shrink-0 text-pole-red-hi" />
            <span>
              {b.address}, {b.city}
            </span>
          </p>
          <p className="mt-1 font-mono text-xs text-zinc-500">
            {b.open_time.slice(0, 5)}–{b.close_time.slice(0, 5)} {tzLabel(b.timezone)}
          </p>
          {b.phone ? (
            <p className="mt-1 flex items-center gap-2 font-mono text-xs text-zinc-400">
              <Phone className="size-3.5 text-pole-blue-hi" /> {b.phone}
            </p>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

async function FooterTagline() {
  const [tenant, { site }] = await Promise.all([getCurrentTenant(), getSite()]);
  const text = site.footer.tagline || `${tenant.tagline ? `${tenant.tagline} ` : ""}${DEFAULT_FOOTER_TAGLINE}`;
  return <p className="mt-4 max-w-xs whitespace-pre-line text-sm text-zinc-400">{text}</p>;
}

async function FooterCopyright() {
  const [tenant, { site }] = await Promise.all([getCurrentTenant(), getSite()]);
  // Tulisan "Dibuat dengan ..." hanya bisa disembunyikan di paket Pro ke atas.
  const plan = PLANS[subscriptionState(tenant).plan];
  const badge = !(site.hide_badge && plan.customDomain);
  return (
    <>
      © {tenant.name}
      {badge ? (
        <>
          {" · "}
          <a href={platformUrl("/")} className="hover:text-white" data-testid="platform-badge">
            Dibuat dengan {PLATFORM.name}
          </a>
        </>
      ) : null}
    </>
  );
}

async function FooterSocial() {
  const { site } = await getSite();
  const s = site.social;
  const wa = waNumber(s.whatsapp);
  const links = [
    s.instagram && { href: `https://instagram.com/${s.instagram}`, label: "Instagram" },
    s.tiktok && { href: `https://tiktok.com/@${s.tiktok}`, label: "TikTok" },
    s.facebook && { href: `https://facebook.com/${s.facebook}`, label: "Facebook" },
    wa && { href: `https://wa.me/${wa}`, label: "WhatsApp" },
  ].filter(Boolean) as { href: string; label: string }[];
  if (!links.length) return null;
  return (
    <div className="mt-5 flex flex-wrap gap-2" data-testid="social-links">
      {links.map((l) => (
        <a
          key={l.label}
          href={l.href}
          target="_blank"
          rel="noreferrer"
          className="rounded-full border border-white/20 px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.16em] text-zinc-300 hover:border-white hover:text-white"
        >
          {l.label}
        </a>
      ))}
    </div>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-auto bg-ink">
      <PoleStripe className="h-1.5" />
      <div className="mx-auto grid max-w-7xl gap-12 px-4 py-14 sm:px-6 lg:grid-cols-[1fr_2fr]">
        <div>
          <Logo />
          <Suspense fallback={<Skeleton className="mt-4 h-10 max-w-xs" />}>
            <FooterTagline />
          </Suspense>
          <Suspense fallback={null}>
            <FooterSocial />
          </Suspense>
          <nav className="mt-6 flex flex-wrap gap-x-5 gap-y-2 font-mono text-[11px] uppercase tracking-[0.18em] text-zinc-500">
            <Link href="/lookbook" className="hover:text-white">
              Lookbook
            </Link>
            <Link href="/capsters" className="hover:text-white">
              Capster
            </Link>
            <Link href="/membership" className="hover:text-white">
              Membership
            </Link>
            <Link href="/home-service" className="hover:text-white">
              Home service
            </Link>
            <Link href="/account" className="hover:text-white">
              Akun
            </Link>
          </nav>
        </div>
        <Suspense
          fallback={
            <div className="grid gap-6 sm:grid-cols-3">
              <Skeleton className="h-28" />
              <Skeleton className="h-28" />
              <Skeleton className="h-28" />
            </div>
          }
        >
          <FooterBranches />
        </Suspense>
      </div>
      <div className="border-t border-white/10 py-5 text-center font-mono text-[11px] uppercase tracking-[0.2em] text-zinc-600">
        <Suspense fallback={null}>
          <FooterCopyright />
        </Suspense>
      </div>
    </footer>
  );
}
