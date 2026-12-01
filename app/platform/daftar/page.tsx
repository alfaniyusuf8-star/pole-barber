import type { Metadata } from "next";
import { Check } from "lucide-react";
import { SignupForm } from "@/components/platform/signup-form";
import { Display, Eyebrow } from "@/components/ui/misc";
import { PLANS, TRIAL_DAYS, planFeatures } from "@/lib/plans";

export const metadata: Metadata = { title: "Daftar barbershop" };

export default function SignupPage() {
  const root = process.env.NEXT_PUBLIC_ROOT_DOMAIN?.trim().toLowerCase() || null;
  return (
    <section className="mx-auto grid w-full max-w-6xl gap-12 px-4 py-14 sm:px-6 lg:grid-cols-[1fr_1.1fr] lg:py-20">
      <div>
        <Eyebrow className="text-pole-red-hi">Gratis {TRIAL_DAYS} hari</Eyebrow>
        <Display as="h1" className="mt-3 text-6xl text-white sm:text-7xl">
          Buka barbershop online kamu.
        </Display>
        <p className="mt-5 text-zinc-400">
          Isi formulir ini dan dalam semenit kamu dapat website booking sendiri plus panel admin. Selama trial semua
          fitur paket Pro aktif:
        </p>
        <ul className="mt-6 space-y-2">
          {planFeatures(PLANS.pro).map((f) => (
            <li key={f} className="flex items-start gap-2 text-sm text-zinc-300">
              <Check className="mt-0.5 size-4 shrink-0 text-emerald-400" /> {f}
            </li>
          ))}
        </ul>
        <p className="mt-6 text-sm text-zinc-500">
          Setelah trial, pilih paket mulai Rp99.000/bulan. Data kamu tetap aman kalau belum sempat bayar.
        </p>
      </div>
      <div className="rounded-3xl border border-line bg-ink-2 p-6 sm:p-8">
        <SignupForm rootDomain={root} />
      </div>
    </section>
  );
}
