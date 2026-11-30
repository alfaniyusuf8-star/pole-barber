import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSessionProfile } from "@/lib/auth";
import { roleHome, safeNext } from "@/lib/safe-redirect";
import { RegisterForm } from "@/components/auth/register-form";
import { Display, Eyebrow, Skeleton } from "@/components/ui/misc";

export const metadata: Metadata = { title: "Daftar" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function RegisterPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <>
      <Eyebrow className="text-pole-blue-hi">Gratis · 1 menit</Eyebrow>
      <Display as="h1" className="mt-2 text-7xl text-white">
        Daftar
      </Display>
      <p className="mb-8 mt-3 text-zinc-400">
        Booking lebih cepat, kumpulkan poin tiap potong, dan dapat bonus kalau ajak teman.
      </p>
      <Suspense fallback={<Skeleton className="h-[28rem]" />}>
        <RegisterSection searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function RegisterSection({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const next = safeNext(typeof sp.next === "string" ? sp.next : "", "");
  const profile = await getSessionProfile();
  if (profile) redirect(next || roleHome(profile.role));
  const referral =
    typeof sp.ref === "string"
      ? sp.ref
          .toUpperCase()
          .replace(/[^A-Z0-9]/g, "")
          .slice(0, 12)
      : "";
  return <RegisterForm next={next} referral={referral} />;
}
