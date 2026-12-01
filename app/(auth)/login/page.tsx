import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSessionProfile } from "@/lib/auth";
import { roleHome, safeNext } from "@/lib/safe-redirect";
import { LoginForm } from "@/components/auth/login-form";
import { Display, Eyebrow, Skeleton } from "@/components/ui/misc";

export const metadata: Metadata = { title: "Masuk" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function LoginPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <>
      <Eyebrow className="text-pole-red-hi">Akun</Eyebrow>
      <Display as="h1" className="mt-2 text-7xl text-white">
        Masuk
      </Display>
      <p className="mb-8 mt-3 text-zinc-400">
        Customer, capster, dan admin masuk dari sini — kamu otomatis diarahkan ke dashboard yang tepat.
      </p>
      <Suspense fallback={<Skeleton className="h-72" />}>
        <LoginSection searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function LoginSection({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const next = safeNext(typeof sp.next === "string" ? sp.next : "", "");
  const profile = await getSessionProfile();
  if (profile) redirect(next || roleHome(profile.role));

  let notice: string | null = null;
  if (next.includes("#booking") || next.startsWith("/booking")) {
    notice = "Masuk dulu untuk mengonfirmasi booking — pilihan cabang, layanan, capster, dan jam kamu sudah tersimpan.";
  } else if (sp.info === "terkonfirmasi") {
    notice = "Email kamu sudah terkonfirmasi. Silakan masuk dengan email & password yang tadi didaftarkan.";
  } else if (sp.error === "confirm") {
    notice = "Link konfirmasi tidak valid atau kedaluwarsa. Coba masuk, atau daftar ulang.";
  } else if (next) {
    notice = "Silakan masuk untuk melanjutkan.";
  }
  return <LoginForm next={next} notice={notice} />;
}
