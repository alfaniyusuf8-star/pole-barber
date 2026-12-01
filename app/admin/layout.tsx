import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { LogOut } from "lucide-react";
import { getSessionProfile } from "@/lib/auth";
import { tenantMetadata } from "@/lib/tenant-metadata";
import { signOutAction } from "@/app/actions/auth";
import { AdminNav } from "@/components/admin/admin-nav";
import { SubscriptionBanner } from "@/components/admin/subscription-banner";
import { Logo } from "@/components/site/logo";
import { buttonClass } from "@/components/ui/button";
import { PoleStripe } from "@/components/ui/misc";

export async function generateMetadata() {
  return tenantMetadata("Admin");
}

async function AdminIdentity() {
  const profile = await getSessionProfile();
  if (!profile) return null;
  return (
    <div className="hidden text-right sm:block">
      <p className="text-sm font-semibold text-white">{profile.full_name}</p>
      <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-zinc-500">
        {profile.role === "admin" ? (profile.branch_id ? "Admin cabang" : "Owner") : profile.role}
      </p>
    </div>
  );
}

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-40 border-b border-white/10 bg-ink/90 backdrop-blur">
        <div className="flex h-16 items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-4">
            <Logo href="/admin" />
            <span className="rounded-full border border-pole-blue/60 px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.22em] text-pole-blue-hi">
              Admin
            </span>
          </div>
          <div className="flex items-center gap-3">
            <Suspense fallback={null}>
              <AdminIdentity />
            </Suspense>
            <Link href="/" className={buttonClass("ghost", "sm", "hidden md:inline-flex")}>
              Lihat situs
            </Link>
            <form action={signOutAction}>
              <button type="submit" className={buttonClass("ghost", "sm", "px-3")} aria-label="Keluar">
                <LogOut className="size-4" />
              </button>
            </form>
          </div>
        </div>
        <PoleStripe className="h-1" />
      </header>
      <div className="flex flex-1 flex-col lg:flex-row">
        <aside className="border-b border-white/10 px-3 py-3 lg:sticky lg:top-[68px] lg:h-[calc(100dvh-68px)] lg:w-64 lg:shrink-0 lg:border-b-0 lg:border-r lg:py-6">
          <AdminNav />
        </aside>
        <main className="min-w-0 flex-1 px-4 py-8 sm:px-8">
          <Suspense fallback={null}>
            <SubscriptionBanner />
          </Suspense>
          {children}
        </main>
      </div>
    </div>
  );
}
