import type { Metadata } from "next";
import { Suspense } from "react";
import { PlatformLoginForm } from "@/components/platform/platform-login-form";
import { Display, Eyebrow, Skeleton } from "@/components/ui/misc";
import { safeNext } from "@/lib/safe-redirect";

export const metadata: Metadata = { title: "Masuk panel platform", robots: { index: false } };
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function PlatformLoginPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <section className="mx-auto w-full max-w-md px-4 py-20">
      <Eyebrow className="text-pole-red-hi">Panel platform</Eyebrow>
      <Display as="h1" className="mt-2 text-6xl text-white">
        Masuk
      </Display>
      <p className="mb-8 mt-3 text-sm text-zinc-400">
        Halaman ini untuk pengelola platform. Pemilik barbershop masuk lewat alamat website tokonya (namatoko…/login).
      </p>
      <Suspense fallback={<Skeleton className="h-64" />}>
        <LoginSection searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

async function LoginSection({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const next = safeNext(typeof sp.next === "string" ? sp.next : "", "/admin");
  const notice = sp.error === "bukan-admin" ? "Akun ini bukan super admin platform." : null;
  return <PlatformLoginForm next={next} notice={notice} />;
}
