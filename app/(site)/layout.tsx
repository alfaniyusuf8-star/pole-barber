import type { ReactNode } from "react";
import { tenantMetadata } from "@/lib/tenant-metadata";
import { SiteHeader } from "@/components/site/header";
import { SiteFooter } from "@/components/site/footer";

export async function generateMetadata() {
  return tenantMetadata();
}

export default function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <SiteHeader />
      <main className="flex-1">{children}</main>
      <SiteFooter />
    </>
  );
}
