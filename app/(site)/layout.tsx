import { Suspense, type ReactNode } from "react";
import { tenantMetadata } from "@/lib/tenant-metadata";
import { SiteHeader } from "@/components/site/header";
import { SiteFooter } from "@/components/site/footer";
import { SiteShell } from "@/components/site/site-shell";

export async function generateMetadata() {
  return tenantMetadata();
}

export default function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<div className="min-h-dvh flex-1" />}>
      <SiteShell>
        <SiteHeader />
        <main className="flex-1">{children}</main>
        <SiteFooter />
      </SiteShell>
    </Suspense>
  );
}
